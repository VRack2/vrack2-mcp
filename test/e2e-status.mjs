/**
 * Device lifecycle via the generic command_execute tool.
 *
 * Usage (platform must be running):
 *   MCP_URL=http://127.0.0.1:4046/mcp SERVICE_ID=argb-test DEVICE_ID=Sine1 node test/e2e-status.mjs
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
const url = process.env.MCP_URL || 'http://127.0.0.1:4046/mcp'
const svc = process.env.SERVICE_ID || 'argb-test'
const dev = process.env.DEVICE_ID || 'Sine1'

const transport = new StreamableHTTPClientTransport(new URL(url))
const client = new Client({ name: 'vrack2-e2e-status', version: '1.0.0' }, { capabilities: {} })
await client.connect(transport)
const tools = await client.listTools()
console.log('TOOLS:', tools.tools.map(t => t.name).sort().join(', '))
let failures = 0
async function call(name, args, expectError = false, okIfText = null) {
  const res = await client.callTool({ name, arguments: args })
  const text = (res.content && res.content[0] && res.content[0].text) || JSON.stringify(res)
  const ok = okIfText ? (res.isError !== true || text.includes(okIfText)) : (expectError ? (res.isError === true) : (res.isError !== true))
  if (!ok) failures++
  console.log(`\n=== [${ok ? 'OK' : 'FAIL'}] ${name}(${JSON.stringify(args)}) isError=${res.isError === true}`)
  console.log(text.length > 1200 ? text.slice(0, 1200) + ' ...' : text)
  return res
}
const exec = (name, data, expectError = false, okIfText = null) => call('command_execute', { name, data }, expectError, okIfText)

await exec('serviceUpdateList', {})
await exec('serviceStart', { service: svc }, false, 'SM_SERVICE_RUNNING')
await exec('service', { service: svc })
// 1. status of started device
await exec('deviceStatus', { service: svc, device: dev })
// 2. stop it, then status must show stopped
await exec('deviceStop', { service: svc, device: dev })
await exec('deviceStatus', { service: svc, device: dev })
// 3. start again, status back to started
await exec('deviceProcess', { service: svc, device: dev })
await exec('deviceStatus', { service: svc, device: dev })
// 4. negative: unknown device must error
await exec('deviceStatus', { service: svc, device: 'NoSuchDevice' }, true)
await client.close()
console.log(failures === 0 ? '\nE2E-STATUS: ALL TESTS PASSED' : `\nE2E-STATUS: ${failures} FAILURE(S)`)
process.exit(failures === 0 ? 0 : 1)
