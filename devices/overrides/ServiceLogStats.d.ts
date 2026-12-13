import CommandOverride, { CommandCard } from '../CommandOverride';
import type Mcp from '../Mcp';
/**
 * Override of the platform serviceLogStats command (Journal device, unified journal).
 *
 * The command is registered in the platform top master (registered = true),
 * reads the unified service journal at the platform level (works whether or not
 * the service is running). The Mcp device provides its compact card and
 * compacts the result: buckets as a compact table.
 */
export default class ServiceLogStats extends CommandOverride {
    readonly name = "serviceLogStats";
    readonly registered = true;
    readonly card: CommandCard;
    execute(mcp: Mcp, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
}
