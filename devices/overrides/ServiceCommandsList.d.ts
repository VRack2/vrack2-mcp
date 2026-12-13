import CommandOverride, { CommandCard } from '../CommandOverride';
import type Mcp from '../Mcp';
/**
 * Override of the serviceCommandsList submaster meta command.
 *
 * The command is registered in the service worker master (not in the platform
 * top master), so the top master does not see it — the Mcp device provides
 * its card (registered = false). The raw result (name -> live command card)
 * is compacted into the {count, captions, rows} table.
 */
export default class ServiceCommandsList extends CommandOverride {
    readonly name = "serviceCommandsList";
    readonly card: CommandCard;
    execute(mcp: Mcp, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
}
