import { Device } from 'vrack2-core';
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
    private httpServer;
    /**
     * Commands hidden from MCP: internal auth/handshake (apiKeyAuth, apiPrivateAuth),
     * broadcast channel (channelJoin/Leave), the destructive structureUpdate and the
     * meta commandsList (the agent uses the commands_list tool instead) —
     * so they are excluded from commands_list / command_info and rejected by command_execute
     */
    private readonly hiddenCommands;
    /**
     * Command overrides registry (name -> CommandOverride): a compact card for
     * command_info / the commands_list table and an optional custom execute.
     * To add a new override — create a class in `overrides/` and add it here.
     */
    private readonly overrides;
    description(): string;
    checkOptions(): {
        [key: string]: any;
    };
    outputs(): {
        [key: string]: any;
    };
    /**
     * Compact a parameter rule into a readable type string, e.g. "string" + maxLength:200 -> "string(200)"
     */
    private paramType;
    /**
     * Recursively compact a command return rule tree into a readable structure:
     * { t, d, def?, captions/rows (object fields) | item (array element) }.
     * Rule-engine noise (checkers, maxLength, ...) is dropped.
     */
    private compactRule;
    /**
     * Build a compact card of one command: name, description,
     * level, owner, parameters (name, type, required, description, example) and the
     * return shape. `raw` is normalized through JSON round-trip first: the Master
     * returns live Rule instances whose data lives in p.rule, and prototype methods
     * (description/default/example) must not be read directly.
     */
    commandCard(name: string, raw: any): {
        [key: string]: any;
    };
    /**
     * Compact the raw service commands object (name -> card) into the same
     * table format as commands_list: {count, captions, rows: [name, description, level]}
     */
    compactList(data: {
        [key: string]: any;
    }): {
        count: number;
        captions: string[];
        rows: any[];
    };
    /**
     * Compact the raw serviceList result (id -> IServiceConfig) into the same
     * table format as compactList — only the fields an agent needs:
     * {count, captions, rows: [id, name, description, filePath, run]}
     */
    compactServiceList(data: {
        [key: string]: any;
    }): {
        count: number;
        captions: string[];
        rows: any[];
    };
    /**
     * Compact the raw log result: entries -> compact table
     * {count, captions, rows: [t, l, n, type, device, port, value]}
     * (port — null for device events). enabled / total / dropped — as is (if present).
     */
    compactLog(data: {
        [key: string]: any;
    }): {
        [key: string]: any;
    };
    /**
     * Compact the raw serviceLogStats result (same shape, as tables):
     * buckets -> compact table {count, captions: [start, end, senders], rows: [start, end, senders]},
     * each senders is a plain array of [device, byType] pairs (no count/captions — the columns are
     * self-evident: device = initiator, byType = type -> count, non-zero only; senders sorted by total count desc).
     * start / end / interval / total — as is.
     */
    compactLogStats(data: {
        [key: string]: any;
    }): {
        start: any;
        end: any;
        interval: any;
        total: any;
        buckets: {
            count: number;
            captions: string[];
            rows: any[];
        };
    };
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
    exec(command: string, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
    /**
     * Format a successful result into the MCP tool response
     */
    private ok;
    /**
     * Format an error into the MCP tool response with the full error context:
     * code, message, stacktrace, dynamic parameters and nested errors —
     * so the client can see where and why the error happened.
     */
    private fail;
    /**
     * Create an MCP server instance with all registered tools
     *
     * @param McpServer SDK server class (loaded dynamically, ESM)
     * @param z zod namespace (for input schemas)
     */
    private makeServer;
    /**
     * Start the HTTP MCP server (streamable HTTP, stateless mode)
     */
    onStartAsync(): Promise<void>;
    onStopAsync(): Promise<void>;
}
