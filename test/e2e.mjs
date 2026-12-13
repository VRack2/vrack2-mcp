/**
 * E2E test for the Vrack2 Mcp device (3 generic tools).
 *
 * Usage (platform must be running):
 *   cd devices/vrack2-mcp
 *   MCP_URL=http://127.0.0.1:4046/mcp SERVICE_ID=smart-light node test/e2e.mjs
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const url = process.env.MCP_URL || 'http://127.0.0.1:4046/mcp'
const svc = process.env.SERVICE_ID || 'smart-light'

const transport = new StreamableHTTPClientTransport(new URL(url))
const client = new Client({ name: 'vrack2-e2e-test', version: '1.0.0' }, { capabilities: {} })

let failures = 0
async function call(name, args, expectError = false, okIfText = null) {
  const res = await client.callTool({ name, arguments: args })
  const text = (res.content && res.content[0] && res.content[0].text) || JSON.stringify(res)
  const shown = text.length > 700 ? text.slice(0, 700) + ' …[truncated]' : text
  const ok = okIfText ? (res.isError !== true || text.includes(okIfText)) : (expectError ? (res.isError === true) : (res.isError !== true))
  if (!ok) failures++
  console.log(`\n=== [${ok ? 'OK' : 'FAIL'}] ${name}(${JSON.stringify(args)}) isError=${res.isError === true}`)
  console.log(shown)
  return res
}

try {
  await client.connect(transport)
  console.log('CONNECTED to', url)

  const tools = await client.listTools()
  const names = tools.tools.map(t => t.name).sort()
  console.log('TOOLS:', names.join(', '))
  const expected = ['command_execute', 'command_info', 'commands_list']
  if (JSON.stringify(names) !== JSON.stringify(expected)) {
    console.log('WARNING: tool list differs from expected:', expected.join(', '))
    failures++
  }

  await call('commands_list', {})
  await call('command_info', { name: 'serviceStart' })
  await call('command_info', { name: 'serviceCommandsList' })
  await call('command_execute', { name: 'serviceUpdateList', data: {} })
  await call('command_execute', { name: 'service', data: { service: svc } })
  await call('command_execute', { name: 'serviceStart', data: { service: svc } }, false, 'SM_SERVICE_RUNNING')
  await call('command_execute', { name: 'serviceCommandsList', data: { service: svc } })
  await call('command_execute', { name: 'serviceLog', data: { service: svc, limit: 5 } })
  await call('command_execute', { name: 'serviceStop', data: { service: svc } }, false, 'SM_SERVICE_NOT_RUN')

  // Negative tests
  await call('command_execute', { name: 'apiKeyAuth', data: {} }, true)
  await call('command_execute', { name: 'noSuchCommand', data: {} }, true)
  await call('command_execute', { name: 'serviceLog', data: {} }, true)
  await call('command_info', { name: 'noSuchCommand' }, true)
} catch (error) {
  failures++
  console.error('\nE2E FATAL:', error)
} finally {
  try { await client.close() } catch { /* cleanup */ }
}

console.log(failures === 0 ? '\nE2E: ALL TESTS PASSED' : `\nE2E: ${failures} FAILURE(S)`)
process.exit(failures === 0 ? 0 : 1)
