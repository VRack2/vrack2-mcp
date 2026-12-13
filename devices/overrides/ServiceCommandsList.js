"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const CommandOverride_1 = __importDefault(require("../CommandOverride"));
/**
 * Override of the serviceCommandsList submaster meta command.
 *
 * The command is registered in the service worker master (not in the platform
 * top master), so the top master does not see it — the Mcp device provides
 * its card (registered = false). The raw result (name -> live command card)
 * is compacted into the {count, captions, rows} table.
 */
class ServiceCommandsList extends CommandOverride_1.default {
    constructor() {
        super(...arguments);
        this.name = 'serviceCommandsList';
        this.card = {
            n: 'serviceCommandsList',
            d: 'Return all commands registered in the submaster of a running service as a compact table '
                + '{count, captions, rows: [name, description, level]} (the same format as commands_list). '
                + 'Executed in the service worker. Requires the "service" parameter (service id, routing) '
                + 'and the service must be running. The full card of one command — serviceCommandInfo {service, command}.',
            lvl: 1000,
            owner: 'vrack2.Service',
            params: {
                captions: ['name', 'type', 'required', 'description', 'example'],
                rows: [['service', 'string(120)', true, 'Service id (routing: must exist and be running)', 'smart-light']],
            },
            return: {
                t: 'object',
                d: 'Compact table of all service commands',
                captions: ['field', 'type', 'description', 'detail'],
                rows: [
                    ['count', 'number', 'Number of commands', null],
                    ['captions', 'array', "Column names: ['name', 'description', 'level']", null],
                    ['rows', 'array', 'Command rows [name, description, level]', null],
                ],
            },
        };
    }
    async execute(mcp, data = {}, level = 1) {
        const result = await mcp.exec(this.name, data, level);
        return mcp.compactList(result);
    }
}
exports.default = ServiceCommandsList;
