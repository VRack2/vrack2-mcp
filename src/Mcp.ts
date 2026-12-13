import { CoreError, Device, Port, Rule } from 'vrack2-core'
import CommandOverride from './CommandOverride'
import ServiceCommandsList from './overrides/ServiceCommandsList'
import ServiceCommandInfo from './overrides/ServiceCommandInfo'
import ServiceList from './overrides/ServiceList'
import ServiceLog from './overrides/ServiceLog'
import ServiceLogStats from './overrides/ServiceLogStats'

/**
 * Mcp — сервер Model Context Protocol (MCP) как устройство платформы VRack2.
 *
 * Универсальный прокси над command API платформы: вместо жёстко заданных
 * тулов под каждую команду предоставляет три MCP-инструмента —
 *   commands_list   — таблица всех доступных команд,
 *   command_info    — компактная карточка команды (параметры, форма return),
 *   command_execute — прямое выполнение любой команды по имени и параметрам,
 * так агент открывает API платформы во время выполнения, без хардкода.
 *
 * Команды топ-мастера выполняются в Master напрямую; субмастер-команды
 * сервисов (serviceCommandsList, serviceDeviceAction, ...) Master автоматически
 * маршрутизирует в ServiceManager -> воркер запущенного сервиса
 * (требуют параметр "service", сервис должен быть запущен).
 *
 * Специальное поведение отдельных команд вынесено в классы-переопределения
 * (CommandOverride): компактная карточка (command_info, строка в commands_list)
 * и/или кастомный execute (компакция результата, композиция из других команд).
 * Реестр — `Mcp.overrides`; добавить новое переопределение = класс в `overrides/`
 * + одна строка в списке.
 *
 * Валидация параметров и уровни доступа проверяются Master платформы.
 * Клиент подключается по HTTP к эндпоинту /mcp (transport: streamable HTTP,
 * stateless-режим — сессии не ведутся).
 *
 * Связь: `Mcp.command -> Master.commandN`
 */
export default class Mcp extends Device {
  private httpServer: any = null

  /**
   * Commands hidden from MCP: internal auth/handshake (apiKeyAuth, apiPrivateAuth),
   * broadcast channel (channelJoin/Leave), the destructive structureUpdate and the
   * meta commandsList (the agent uses the commands_list tool instead) —
   * so they are excluded from commands_list / command_info and rejected by command_execute
   */
  private readonly hiddenCommands = new Set(['apiKeyAuth', 'apiPrivateAuth', 'channelJoin', 'channelLeave', 'structureUpdate', 'commandsList'])

  /**
   * Command overrides registry (name -> CommandOverride): a compact card for
   * command_info / the commands_list table and an optional custom execute.
   * To add a new override — create a class in `overrides/` and add it here.
   */
  private readonly overrides = new Map<string, CommandOverride>([
    new ServiceCommandsList(),
    new ServiceCommandInfo(),
    new ServiceList(),
    new ServiceLog(),
    new ServiceLogStats(),
  ].map((o) => [o.name, o]))

  description(): string {
    return `Mcp — встроенный в платформу VRack2 сервер Model Context Protocol (MCP).
Предоставляет command API платформы внешним клиентам — IDE (Cursor, Claude Desktop, Cline) и LLM-агентам
как три MCP-инструмента: commands_list (таблица команд), command_info (карточка команды: параметры и return),
command_execute (прямое выполнение команды по имени и параметрам).
Субмастер-команды сервисов (serviceCommandsList, serviceDeviceAction, ...) маршрутизируются автоматически
в запущенный сервис (обязателен параметр "service").
Валидация параметров и уровни доступа проверяются Master платформы.`
  }

  checkOptions(): { [key: string]: any } {
    return {
      port: Rule.number().integer().min(0).max(65535).default(4046)
        .description('TCP port of the MCP HTTP endpoint'),
      host: Rule.string().default('')
        .description('Interface to bind to (empty string — all interfaces)'),
      token: Rule.string().default('')
        .description('Optional Bearer token for request protection (empty — no protection)'),
    }
  }

  outputs(): { [key: string]: any } {
    return {
      command: Port.return().description('Internal command execution via Master'),
    }
  }

  /**
   * Compact a parameter rule into a readable type string, e.g. "string" + maxLength:200 -> "string(200)"
   */
  private paramType(p: any): string {
    let t = (p && p.type) || 'any'
    for (const r of (p && p.rules) || []) {
      if (r && r.name === 'maxLength' && r.args) t = `${t}(${r.args})`
    }
    return t
  }

  /**
   * Recursively compact a command return rule tree into a readable structure:
   * { t, d, def?, captions/rows (object fields) | item (array element) }.
   * Rule-engine noise (checkers, maxLength, ...) is dropped.
   */
  private compactRule(rule: any): { [key: string]: any } {
    const out: { [key: string]: any } = {}
    if (!rule) return out
    if (rule.type) out.t = rule.type
    if (rule.description) out.d = rule.description
    if (rule.default !== undefined) out.def = rule.default
    for (const r of rule.rules || []) {
      if (r && r.name === 'fields' && r.args && typeof r.args === 'object') {
        const rows: Array<any> = []
        for (const [name, field] of Object.entries(r.args) as Array<[string, any]>) {
          const fr = (field && field.rule) || field
          if (!fr || typeof fr !== 'object' || !fr.type) continue
          // detail: recursive shape of nested fields (object fields / array item), null for scalar fields
          const nested = (fr.rules || []).some((cr: any) => cr && (cr.name === 'fields' || cr.name === 'contain'))
          rows.push([name, fr.type, fr.description || '', nested ? this.compactRule(fr) : null])
        }
        if (rows.length) {
          out.captions = ['field', 'type', 'description', 'detail']
          out.rows = rows
        }
      } else if (r && r.name === 'contain' && r.args && r.args.rule) {
        out.item = this.compactRule(r.args.rule)
      }
    }
    return out
  }

  /**
   * Build a compact card of one command: name, description,
   * level, owner, parameters (name, type, required, description, example) and the
   * return shape. `raw` is normalized through JSON round-trip first: the Master
   * returns live Rule instances whose data lives in p.rule, and prototype methods
   * (description/default/example) must not be read directly.
   */
  commandCard(name: string, raw: any) {
    const cmd = JSON.parse(JSON.stringify(raw))
    const rows: Array<any> = []
    for (const [pname, p] of Object.entries((cmd.rules || {})) as Array<[string, any]>) {
      let d = (p && p.description) || ''
      if (p && p.default !== undefined) d = d ? `${d} (default: ${JSON.stringify(p.default)})` : `default: ${JSON.stringify(p.default)}`
      rows.push([pname, this.paramType(p), !!(p && p.require), d, (p && p.example) !== undefined && p.example !== '' ? p.example : null])
    }
    const card: { [key: string]: any } = {
      n: cmd.command || name,
      d: cmd.description || cmd.short || '',
      lvl: cmd.level,
      owner: cmd.owner || '',
      params: { captions: ['name', 'type', 'required', 'description', 'example'], rows },
    }
    if (cmd.return) card.return = this.compactRule(cmd.return)
    return card
  }

  /**
   * Compact the raw service commands object (name -> card) into the same
   * table format as commands_list: {count, captions, rows: [name, description, level]}
   */
  compactList(data: { [key: string]: any }) {
    const rows: Array<any> = Object.keys(data).sort()
      .map((name) => [name, data[name].description || data[name].short || '', data[name].level])
    return { count: rows.length, captions: ['name', 'description', 'level'], rows }
  }

  /**
   * Compact the raw serviceList result (id -> IServiceConfig) into the same
   * table format as compactList — only the fields an agent needs:
   * {count, captions, rows: [id, name, description, filePath, run]}
   */
  compactServiceList(data: { [key: string]: any }) {
    const rows: Array<any> = Object.keys(data).sort()
      .map((id) => [id, data[id].name || '', data[id].description || '', data[id].filePath || '', !!data[id].run])
    return { count: rows.length, captions: ['id', 'name', 'description', 'filePath', 'run'], rows }
  }

  /**
   * Compact the raw log result: entries -> compact table
   * {count, captions, rows: [t, l, n, type, device, port, value]}
   * (port — null for device events). enabled / total / dropped — as is (if present).
   */
  compactLog(data: { [key: string]: any }) {
    const rows: Array<any> = (data.entries || []).map((e: any) => [e.t, e.l, e.n, e.type, e.device, e.port === undefined ? null : e.port, e.value])
    const out: { [key: string]: any } = {
      entries: { count: rows.length, captions: ['t', 'l', 'n', 'type', 'device', 'port', 'value'], rows },
      total: data.total,
    }
    if (data.enabled !== undefined) out.enabled = data.enabled
    if (data.dropped !== undefined) out.dropped = data.dropped
    return out
  }

  /**
   * Compact the raw serviceLogStats result (same shape, as tables):
   * buckets -> compact table {count, captions: [start, end, senders], rows: [start, end, senders]},
   * each senders is a plain array of [device, byType] pairs (no count/captions — the columns are
   * self-evident: device = initiator, byType = type -> count, non-zero only; senders sorted by total count desc).
   * start / end / interval / total — as is.
   */
  compactLogStats(data: { [key: string]: any }) {
    const buckets: Array<any> = (data.buckets || []).map((b: any) => {
      const senders: Array<any> = (b.senders || []).map((s: any) => [s.device, s.byType || {}])
      return [b.start, b.end, senders]
    })
    return {
      start: data.start,
      end: data.end,
      interval: data.interval,
      total: data.total,
      buckets: { count: buckets.length, captions: ['start', 'end', 'senders'], rows: buckets },
    }
  }

  /**
   * Execute an internal platform command via Master
   *
   * The caller level must be <= the command level (lower number = more privileged);
   * level 1 passes every listed command and is rejected by internal level-0 ones.
   *
   * @param command Registered command name (serviceStart, serviceCommandsList, ...)
   * @param data Command parameters
   * @param level Caller access level
   * @return Command handler result
   */
  async exec(command: string, data: { [key: string]: any } = {}, level: number = 1): Promise<any> {
    this.notify('request', { command, data, level })
    return await this.ports.output.command.push({ command, data, level })
  }

  /**
   * Format a successful result into the MCP tool response
   */
  private ok(result: any) {
    return { content: [{ type: 'text', text: JSON.stringify(result ?? {}, null, 2) }] }
  }

  /**
   * Format an error into the MCP tool response with the full error context:
   * code, message, stacktrace, dynamic parameters and nested errors —
   * so the client can see where and why the error happened.
   */
  private fail(error: any) {
    return { content: [{ type: 'text', text: JSON.stringify(CoreError.objectify(error)) }], isError: true }
  }

  /**
   * Create an MCP server instance with all registered tools
   *
   * @param McpServer SDK server class (loaded dynamically, ESM)
   * @param z zod namespace (for input schemas)
   */
  private makeServer(McpServer: any, z: any) {
    const server = new McpServer(
      { name: 'vrack2', version: '1.0.0' },
      { capabilities: { tools: {} } }
    )

    server.registerTool('commands_list', {
      title: 'Platform commands list',
      description: 'Compact table of all commands available via MCP: the commands registered in the platform Master '
        + 'plus serviceCommandsList / serviceCommandInfo (the submaster command catalog of a running service). '
        + 'Use it to discover what can be called. For the full card of one command '
        + '(parameters and return shape) use command_info with a name from this list. '
        + 'Execute commands with command_execute.',
      inputSchema: {},
    }, async () => {
      try {
        const data: { [key: string]: any } = await this.exec('commandsList', {})
        const rows: Array<any> = Object.keys(data).filter((name) => !this.hiddenCommands.has(name)).sort()
          .map((name) => [name, data[name].description || data[name].short || '', data[name].level])
        // Overrides not registered in the top master (submaster meta commands, Mcp-implemented ones) — append their rows
        for (const o of this.overrides.values()) {
          if (!o.registered) rows.push(o.listRow())
        }
        return this.ok({ count: rows.length, captions: ['name', 'description', 'level'], rows })
      } catch (e: any) {
        return this.fail(e)
      }
    })

    server.registerTool('command_info', {
      title: 'Platform command info',
      description: 'Full compact card of a command: description, level, owner, '
        + 'parameters (name, type, required, description, example) and the return shape '
        + '(object fields or array item, recursively: type + description). '
        + 'Command names — see commands_list (including serviceCommandsList, serviceCommandInfo).',
      inputSchema: { name: z.string().describe('Command name (see commands_list), e.g. "apiKeyAdd", "serviceCommandsList", "serviceCommandInfo"') },
    }, async ({ name }: { name: string }) => {
      try {
        if (this.hiddenCommands.has(name)) {
          throw new Error(`Command "${name}" is not available via MCP (internal platform command)`)
        }
        const o = this.overrides.get(name)
        if (o) return this.ok(o.card)
        const data: { [key: string]: any } = await this.exec('commandsList', {})
        const raw = data[name]
        if (!raw) {
          const virtual = [...this.overrides.values()].filter((ov) => !ov.registered).map((ov) => ov.name)
          const available = Object.keys(data).filter((n) => !this.hiddenCommands.has(n)).concat(virtual).sort().join(', ')
          throw new Error(`Command "${name}" not found. Available: ${available}`)
        }
        return this.ok(this.commandCard(name, raw))
      } catch (e: any) {
        return this.fail(e)
      }
    })

    server.registerTool('command_execute', {
      title: 'Platform command execute',
      description: 'Execute a platform command by name with its parameters. '
        + 'Command names — from commands_list (platform Master commands, including serviceCommandsList, serviceCommandInfo); '
        + 'service submaster command names (serviceDeviceAction, serviceLog, ...) — from the return of '
        + 'command_execute(serviceCommandsList, { service }), a compact table [name, description, level]; '
        + 'the full card of one of them — command_execute(serviceCommandInfo, { service, command }). '
        + 'Parameters — per the command card (see command_info); '
        + 'submaster commands require the "service" parameter (service id, the service must be running). '
        + 'The platform Master validates the parameters and enforces the access level.',
      inputSchema: {
        name: z.string().describe('Command name (see commands_list or the return of serviceCommandsList), e.g. "serviceStart", "serviceCommandsList", "serviceCommandInfo"'),
        data: z.record(z.any()).describe('Command parameters as a JSON object ({} if the command takes none)').optional(),
      },
    }, async ({ name, data }: { name: string, data?: { [key: string]: any } }) => {
      try {
        if (this.hiddenCommands.has(name)) {
          throw new Error(`Command "${name}" is not available via MCP (internal platform command)`)
        }
        const o = this.overrides.get(name)
        if (o) return this.ok(await o.execute(this, data || {}, 1))
        return this.ok(await this.exec(name, data || {}, 1))
      } catch (e: any) {
        return this.fail(e)
      }
    })

    return server
  }

  /**
   * Start the HTTP MCP server (streamable HTTP, stateless mode)
   */
  async onStartAsync(): Promise<void> {
    // MCP SDK is an ESM package — load it via dynamic import (device is compiled to CommonJS)
    const [mcpMod, transportMod, expressMod, zMod] = await Promise.all([
      import('@modelcontextprotocol/sdk/server/mcp.js'),
      import('@modelcontextprotocol/sdk/server/streamableHttp.js'),
      import('express'),
      import('zod'),
    ]) as any
    const { McpServer } = mcpMod
    const { StreamableHTTPServerTransport } = transportMod
    const express = (expressMod && expressMod.default) || expressMod
    const z = zMod.z || zMod

    const app = express()
    app.use(express.json({ limit: '1mb' }))

    // Optional Bearer token protection
    if (this.options.token) {
      app.use('/mcp', (req: any, res: any, next: any) => {
        if ((req.headers['authorization'] || '') !== `Bearer ${this.options.token}`) {
          return res.status(401).json({ error: 'Unauthorized' })
        }
        return next()
      })
    }

    // One request — one server + transport (stateless mode, no sessions)
    const handlePost = async (req: any, res: any) => {
      let transport: any = null
      let server: any = null
      try {
        transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
        server = this.makeServer(McpServer, z)
        await server.connect(transport)
        await transport.handleRequest(req, res, req.body)
      } catch (error: any) {
        this.error('error', { message: (error && error.message) || String(error) })
        if (!res.headersSent) {
          res.status(500).json({
            jsonrpc: '2.0', id: null,
            error: { code: -32603, message: (error && error.message) || 'Internal error' },
          })
        }
      } finally {
        try { await transport?.close() } catch { /* resource cleanup */ }
        try { await server?.close() } catch { /* resource cleanup */ }
      }
    }

    app.post('/mcp', (req: any, res: any) => { void handlePost(req, res) })
    app.get('/mcp', (_req: any, res: any) => res.status(405).json({ error: 'Stateless MCP server: use POST /mcp' }))
    app.delete('/mcp', (_req: any, res: any) => res.status(405).json({ error: 'Stateless MCP server: sessions are not supported' }))

    this.httpServer = app.listen(this.options.port, this.options.host, () => {
      this.notify('started', { port: this.options.port, host: this.options.host || '0.0.0.0' })
    })
  }

  async onStopAsync(): Promise<void> {
    if (this.httpServer) this.httpServer.close()
  }
}
