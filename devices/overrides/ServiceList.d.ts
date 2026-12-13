import CommandOverride, { CommandCard } from '../CommandOverride';
import type Mcp from '../Mcp';
/**
 * Override of the serviceList command.
 *
 * The command is registered in the platform top master (registered = true,
 * so no extra commands_list row), but the raw IServiceConfig shape is not
 * what an agent needs — the Mcp device presents a compact card and compacts
 * the result into the {count, captions, rows} table.
 */
export default class ServiceList extends CommandOverride {
    readonly name = "serviceList";
    readonly registered = true;
    readonly card: CommandCard;
    execute(mcp: Mcp, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
}
