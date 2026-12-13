import CommandOverride, { CommandCard } from '../CommandOverride';
import type Mcp from '../Mcp';
/**
 * Override of the platform serviceLog command (Journal device, unified journal).
 *
 * The command is registered in the platform top master (registered = true),
 * reads the unified service journal at the platform level (works whether or not
 * the service is running). The Mcp device provides its compact card and
 * compacts the result: entries becomes a compact table
 * {count, captions, rows: [t, l, n, type, device, port, value]}.
 */
export default class ServiceLog extends CommandOverride {
    readonly name = "serviceLog";
    readonly registered = true;
    readonly card: CommandCard;
    execute(mcp: Mcp, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
}
