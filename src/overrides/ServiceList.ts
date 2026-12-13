import CommandOverride, { CommandCard } from '../CommandOverride'
import type Mcp from '../Mcp'

/**
 * Override of the serviceList command.
 *
 * The command is registered in the platform top master (registered = true,
 * so no extra commands_list row), but the raw IServiceConfig shape is not
 * what an agent needs — the Mcp device presents a compact card and compacts
 * the result into the {count, captions, rows} table.
 */
export default class ServiceList extends CommandOverride {
  readonly name = 'serviceList'

  readonly registered = true

  readonly card: CommandCard = {
    n: 'serviceList',
    d: 'Return all platform services as a compact table '
      + '{count, captions, rows: [id, name, description, filePath, run]} (run — true if the service is running). '
      + 'Use the id as the "service" parameter of service submaster commands (serviceCommandsList, ...). '
      + 'The full IServiceConfig of one service — the command "service" { service }.',
    lvl: 3,
    owner: 'vrack2.ServiceManager',
    params: {
      captions: ['name', 'type', 'required', 'description', 'example'],
      rows: [],
    },
    return: {
      t: 'object',
      d: 'Compact table of all services',
      captions: ['field', 'type', 'description', 'detail'],
      rows: [
        ['count', 'number', 'Number of services', null],
        ['captions', 'array', "Column names: ['id', 'name', 'description', 'filePath', 'run']", null],
        ['rows', 'array', 'Service rows [id, name, description, filePath, run]', null],
      ],
    },
  }

  async execute(mcp: Mcp, data: { [key: string]: any } = {}, level: number = 1): Promise<any> {
    const result: { [key: string]: any } = await mcp.exec(this.name, data, level)
    return mcp.compactServiceList(result)
  }
}
