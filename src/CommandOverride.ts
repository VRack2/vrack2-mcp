import type Mcp from './Mcp'

/**
 * Compact command card: name, description, level, owner,
 * parameters (name, type, required, description, example) and the return shape.
 * The same shape as the Mcp.commandCard() result.
 */
export interface CommandCard {
  n: string
  d: string
  lvl: number
  owner: string
  params: { captions: string[], rows: Array<any> }
  return?: { [key: string]: any }
}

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
export default abstract class CommandOverride {
  /** Command name (the key in the Mcp.overrides registry) */
  abstract readonly name: string

  /** Compact card of the command (command_info answer; source of the commands_list row) */
  abstract readonly card: CommandCard

  /**
   * Whether the command is registered in the platform top master.
   * false (default) — the top master does not see it (a submaster meta command,
   * or one implemented by the Mcp device itself), so its row is appended
   * to the commands_list table manually.
   */
  readonly registered: boolean = false

  /** Row for the commands_list table: [name, description, level] (from card) */
  listRow(): [string, string, number] {
    return [this.name, this.card.d, this.card.lvl]
  }

  /**
   * Execute the command (default — straight passthrough to the platform)
   *
   * @param mcp The Mcp device instance (access to exec and the compact helpers)
   * @param data Command parameters
   * @param level Caller access level
   * @return The (possibly compacted) command result
   */
  async execute(mcp: Mcp, data: { [key: string]: any } = {}, level: number = 1): Promise<any> {
    return await mcp.exec(this.name, data, level)
  }
}
