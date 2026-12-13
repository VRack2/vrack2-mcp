"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * CommandOverride — a platform command override for the Mcp device:
 * a compact card (the command_info answer, and the commands_list row)
 * plus an optional custom execute (compact the raw result, compose from other commands).
 *
 * Default execute — a straight passthrough to the platform (mcp.exec),
 * so a card-only override needs no execute method at all.
 *
 * A concrete override is a class with `name` and `card` (plus `execute`
 * if the raw platform result must be transformed) — see the `overrides/` directory.
 * Adding a new one: create the class, register it in the Mcp.overrides list.
 *
 * @see Mcp
 */
class CommandOverride {
    constructor() {
        /**
         * Whether the command is registered in the platform top master.
         * false (default) — the top master does not see it (a submaster meta command,
         * or one implemented by the Mcp device itself), so its row is appended
         * to the commands_list table manually.
         */
        this.registered = false;
    }
    /** Row for the commands_list table: [name, description, level] (from card) */
    listRow() {
        return [this.name, this.card.d, this.card.lvl];
    }
    /**
     * Execute the command (default — straight passthrough to the platform)
     *
     * @param mcp The Mcp device instance (access to exec and the compact helpers)
     * @param data Command parameters
     * @param level Caller access level
     * @return The (possibly compacted) command result
     */
    async execute(mcp, data = {}, level = 1) {
        return await mcp.exec(this.name, data, level);
    }
}
exports.default = CommandOverride;
