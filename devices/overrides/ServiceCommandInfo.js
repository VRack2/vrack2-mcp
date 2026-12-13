"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const CommandOverride_1 = __importDefault(require("../CommandOverride"));
/**
 * Override of the serviceCommandInfo meta command.
 *
 * The command is not registered in the platform at all — the Mcp device
 * implements it on top of serviceCommandsList: fetch the service's raw card
 * and compact it into a command card.
 */
class ServiceCommandInfo extends CommandOverride_1.default {
    constructor() {
        super(...arguments);
        this.name = 'serviceCommandInfo';
        this.card = {
            n: 'serviceCommandInfo',
            d: 'Full compact card of one service command: description, level, owner, '
                + 'parameters (name, type, required, description, example) and the return shape '
                + '(object fields or array item, recursively: type + description). '
                + 'Implemented by the Mcp device on top of serviceCommandsList. '
                + 'Requires the "service" and "command" parameters; the service must be running.',
            lvl: 1000,
            owner: 'vrack2.Mcp',
            params: {
                captions: ['name', 'type', 'required', 'description', 'example'],
                rows: [
                    ['service', 'string(120)', true, 'Service id (routing: must exist and be running)', 'music-stream'],
                    ['command', 'string(120)', true, 'Service command name (see the return of serviceCommandsList)', 'serviceDeviceAction'],
                ],
            },
            return: {
                t: 'object',
                d: 'Compact command card (same shape as command_info)',
                captions: ['field', 'type', 'description', 'detail'],
                rows: [
                    ['n', 'string', 'Command name/identifier', null],
                    ['d', 'string', 'Command description', null],
                    ['lvl', 'number', 'Level for access this command', null],
                    ['owner', 'string', 'Owner module of this command', null],
                    ['params', 'object', 'Parameters table {captions, rows: [name, type, required, description, example]}', null],
                    ['return', 'object', 'Return shape (type + description, nested fields)', null],
                ],
            },
        };
    }
    async execute(mcp, data = {}, level = 1) {
        const d = data || {};
        const result = await mcp.exec('serviceCommandsList', { service: d.service }, level);
        const raw = result[d.command];
        if (!raw) {
            const available = Object.keys(result).sort().join(', ');
            throw new Error(`Service command "${d.command}" not found. Available: ${available}`);
        }
        return mcp.commandCard(d.command, raw);
    }
}
exports.default = ServiceCommandInfo;
