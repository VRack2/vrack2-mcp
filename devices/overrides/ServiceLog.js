"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const CommandOverride_1 = __importDefault(require("../CommandOverride"));
/**
 * Override of the platform serviceLog command (Journal device, unified journal).
 *
 * The command is registered in the platform top master (registered = true),
 * reads the unified service journal at the platform level (works whether or not
 * the service is running). The Mcp device provides its compact card and
 * compacts the result: entries becomes a compact table
 * {count, captions, rows: [t, l, n, type, device, port, value]}.
 */
class ServiceLog extends CommandOverride_1.default {
    constructor() {
        super(...arguments);
        this.name = 'serviceLog';
        this.registered = true;
        this.card = {
            n: 'serviceLog',
            d: 'Read the unified VRack2 journal of a service: device events + outgoing port pushes. '
                + 'Works whether or not the service is running (the journal lives at the platform level). '
                + 'Consecutive identical values are compacted into one record (t/l/n). '
                + 'Via MCP entries is a compact table {count, captions: [t, l, n, type, device, port, value], rows: [...]}.',
            lvl: 3,
            owner: 'vrack2.Journal',
            params: {
                captions: ['name', 'type', 'required', 'description', 'example'],
                rows: [
                    ['service', 'string(120)', true, 'Service id', 'music-stream'],
                    ['limit', 'number', false, 'Max entries to return (latest), 1..100000 (default: 20)', 50],
                    ['device', 'string', false, 'Filter by device id (empty — no filter)', 'Mixer1'],
                    ['type', 'string', false, 'Filter by entry type: port|notify|alert|event|terminal|error|terminate (empty — no filter)', 'error'],
                    ['since', 'any', false, 'Only entries with t >= this timestamp: ms number or "now-1h"-like spec (0 — no filter)', 'now-3d'],
                    ['until', 'any', false, 'Only entries with t <= this timestamp: ms number or "now-1h"-like spec (default: "now")', 'now'],
                ],
            },
            return: {
                t: 'object',
                d: 'Journal read result',
                captions: ['field', 'type', 'description', 'detail'],
                rows: [
                    ['entries', 'object', 'Compact table {count, captions, rows}', { captions: ['t', 'l', 'n', 'type', 'device', 'port', 'value'], d: 'port — null for device events' }],
                    ['total', 'number', 'Total stored entries', null],
                ],
            },
        };
    }
    async execute(mcp, data = {}, level = 1) {
        const result = await mcp.exec(this.name, data, level);
        return mcp.compactLog(result);
    }
}
exports.default = ServiceLog;
