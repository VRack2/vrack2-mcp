"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const CommandOverride_1 = __importDefault(require("../CommandOverride"));
/**
 * Override of the platform serviceLogStats command (Journal device, unified journal).
 *
 * The command is registered in the platform top master (registered = true),
 * reads the unified service journal at the platform level (works whether or not
 * the service is running). The Mcp device provides its compact card and
 * compacts the result: buckets as a compact table.
 */
class ServiceLogStats extends CommandOverride_1.default {
    constructor() {
        super(...arguments);
        this.name = 'serviceLogStats';
        this.registered = true;
        this.card = {
            n: 'serviceLogStats',
            d: 'Compact journal statistics: per time bucket over an arbitrary period — who (device) sent what (by type) and how much. '
                + 'Works whether or not the service is running (the journal lives at the platform level). '
                + 'Via MCP buckets is a compact table {count, captions: [start, end, senders], rows: [...]}, '
                + 'each senders is a plain array of [device, byType] pairs.',
            lvl: 3,
            owner: 'vrack2.Journal',
            params: {
                captions: ['name', 'type', 'required', 'description', 'example'],
                rows: [
                    ['service', 'string(120)', true, 'Service id', 'music-stream'],
                    ['period', 'string', false, 'Period "start:end"; bounds accept ms numbers or "now-1h"-like specs (default: now-24h:now)', 'now-30d:now'],
                    ['interval', 'string', false, 'Bucket size: "15m", "1h", "1d", "1w" or plain ms (default: 1h)', '1d'],
                    ['types', 'array', false, 'Filter by entry type: port|notify|alert|event|terminal|error|terminate (empty — all)', ['error']],
                    ['devices', 'array', false, 'Filter by device id (empty — all)', ['Mixer1']],
                    ['maxBuckets', 'number', false, 'Max buckets to return, 2..20000 (default: 5000)', 5000],
                ],
            },
            return: {
                t: 'object',
                d: 'Compact journal statistics',
                captions: ['field', 'type', 'description', 'detail'],
                rows: [
                    ['start', 'number', 'Period start (ms)', null],
                    ['end', 'number', 'Period end (ms)', null],
                    ['interval', 'string', 'Bucket size (as requested)', null],
                    ['total', 'number', 'Total records in period (after filters)', null],
                    ['buckets', 'object', 'Compact table {count, captions, rows}', { captions: ['start', 'end', 'senders'], d: 'each senders is a plain array of [device, byType] pairs' }],
                ],
            },
        };
    }
    async execute(mcp, data = {}, level = 1) {
        const result = await mcp.exec(this.name, data, level);
        return mcp.compactLogStats(result);
    }
}
exports.default = ServiceLogStats;
