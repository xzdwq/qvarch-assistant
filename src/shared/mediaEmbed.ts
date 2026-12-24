/**
 * A picture of a note as its text has it: `![[.images/<file>]]` alone on its line, with the width it is shown at —
 * `![[.images/<file>|300]]` (px; Obsidian's `|300x200` is read too: its width). The one place that reads and writes it.
 */

const IMAGE_FILE = String.raw`\.images\/[\w.-]+\.(?:png|jpe?g|gif|webp|bmp)`
/** A picture of a note / a board: vault/.images/<file>. */
export const IMAGE_REL = new RegExp(`^${IMAGE_FILE}$`, 'i')
/** A line that is a picture (what it says — imageEmbedOf). */
export const IMAGE_EMBED = new RegExp(String.raw`^!\[\[(${IMAGE_FILE})(?:\|\s*(\d{1,5})(?:x\d{1,5})?\s*)?\]\]\s*$`, 'i')

export interface ImageEmbed {
  /** The file in the vault. */
  rel: string
  /** The width it is shown at, px (none — its own, the note's at most). */
  width?: number
}
/** The picture a line is (none — not a picture's line). */
export function imageEmbedOf(line: string): ImageEmbed | undefined {
  const m = IMAGE_EMBED.exec(line.trim())
  if (!m) return undefined
  const width = Number(m[2] ?? 0)
  return { rel: m[1], ...(width ? { width } : {}) }
}
/** A picture's line. */
export const imageEmbed = (rel: string, width?: number): string => (width ? `![[${rel}|${width}]]` : `![[${rel}]]`)

/** The pictures a note or a board has (anywhere in its text — a board keeps them in its JSON). */
export function imagesOf(text: string): string[] {
  return [...new Set(text.match(new RegExp(IMAGE_FILE, 'gi')) ?? [])]
}

/** What an embed `![[target|…]]` points to, by the text in its brackets (after `|` — how it is shown). */
export const embedTarget = (inner: string): string => inner.split('|')[0].trim()

/** The least width a picture is dragged to, px. */
export const IMAGE_MIN_WIDTH = 48
/** A width as dragged, within its bounds: not a dot, not wider than the note (`max`). */
export const imageWidth = (want: number, max: number): number => Math.round(Math.max(1, Math.min(Math.max(want, IMAGE_MIN_WIDTH), max)))
