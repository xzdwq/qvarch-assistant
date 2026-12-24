import { clipText } from '../../shared/agent/clip'
import { maskNoteText, SecretMask } from '../../shared/notebook/hiddenFields'
import type { McpTool } from '../mcp'

/**
 * What the AI is given, its hidden values masked (blocks with `hide`): the data blocks' hidden fields in any note text,
 * and every hidden text the window found in the notes' results (sent here, kept in memory only) — wherever it shows.
 */
export class ModelMask {
  private secrets = new SecretMask([])

  /** The hidden texts now (the window sends them as the notes' runs change). */
  set(list: unknown): void {
    this.secrets = new SecretMask(Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : [])
  }
  /** A text as the AI reads it. */
  text(s: string): string {
    return this.secrets.text(maskNoteText(s))
  }
  /**
   * A long text's part as the AI reads it (`clipText`), masked whole first: a hidden value on the border of two parts,
   * or a block whose start is in the part before, would not be known by the part alone.
   */
  part(s: string, offset = 0): string {
    return clipText(this.text(s), offset)
  }
  /** Tools whose answers (and errors) the AI reads masked. */
  tools(list: McpTool[]): McpTool[] {
    return list.map((t) => ({
      ...t,
      run: async (args) => {
        try {
          return this.text(await t.run(args))
        } catch (e) {
          throw new Error(this.text(e instanceof Error ? e.message : String(e)))
        }
      },
    }))
  }
}

/** The one mask of the app's AI (its turns and the MCP server alike). */
export const modelMask = new ModelMask()
