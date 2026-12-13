import CommandOverride, { CommandCard } from '../CommandOverride';
import type Mcp from '../Mcp';
/**
 * Override of the serviceCommandInfo meta command.
 *
 * The command is not registered in the platform at all — the Mcp device
 * implements it on top of serviceCommandsList: fetch the service's raw card
 * and compact it into a command card.
 */
export default class ServiceCommandInfo extends CommandOverride {
    readonly name = "serviceCommandInfo";
    readonly card: CommandCard;
    execute(mcp: Mcp, data?: {
        [key: string]: any;
    }, level?: number): Promise<any>;
}
