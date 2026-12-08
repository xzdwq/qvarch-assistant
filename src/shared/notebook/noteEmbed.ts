import { placeLine } from './links'

/**
 * A note shown inside another (`![[Заметка]]`, `![[папка/Заметка#Раздел]]`, alone on its line — Obsidian's embed): the
 * other note, or one of its sections, drawn in place and kept as it is there now. Pictures and recordings
 * (`![[.images/…]]`, `![[.audio/…]]`) are the editor's own embeds, not notes.
 */

const EMBED_LINE = /^!\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]\s*$/
/** The vault's own folders of media (their embeds are pictures and recordings). */
const MEDIA = /^\.(images|audio|files)\//i
/** A file of another kind (`pic.png`, `a.pdf`): not a note. */
const FILE_EXT = /\.(?!md$)[a-z][a-z0-9]{1,4}$/i
const FENCE = /^\s*(```|~~~)/

/** A line's embedded note: the note named and the place in it (none — the whole note). */
export interface NoteEmbed {
  note: string
  place?: string
}
export function noteEmbedOf(line: string): NoteEmbed | undefined {
  const m = EMBED_LINE.exec(line.trim())
  if (!m) return undefined
  const [note, ...rest] = m[1].split('#')
  if (!note.trim() || MEDIA.test(note.trim()) || FILE_EXT.test(note.trim())) return undefined
  const place = rest.join('#').trim()
  return { note: note.trim(), ...(place ? { place } : {}) }
}

/** A heading's level (none — not a heading line). */
const levelOf = (line: string): number | undefined => {
  const m = /^(#{1,6})\s/.exec(line)
  return m ? m[1].length : undefined
}
/** The app's own mark lines a note may start with (a shared note's `<!-- qa:shared … -->`): before its front matter. */
export const MARK_LINE = /^<!-- qa:[^\n]*-->\s*$/
/**
 * A note's front matter (YAML between `---` lines at its start, after the app's marks): its `---` line and the line
 * after its closing one (0-based); none — no front matter.
 */
export function frontRange(text: string): { from: number; to: number } | undefined {
  const lines = text.split('\n')
  let from = 0
  while (from < lines.length && MARK_LINE.test(lines[from])) from++
  if (lines[from]?.trim() !== '---') return undefined
  for (let i = from + 1; i < lines.length; i++) if (/^(---|\.\.\.)\s*$/.test(lines[i])) return { from, to: i + 1 }
  return undefined
}
/** How many lines a note's head takes: its marks and front matter (0 — no front matter). */
export const frontLines = (text: string): number => frontRange(text)?.to ?? 0

/**
 * What an embed shows of a note: the whole note without its front matter; a place — from its heading to the next
 * heading as high or higher (a line that is not a heading — that line's paragraph, to the next blank line).
 * None — the place is not in the note.
 */
export function embedText(text: string, place?: string): string | undefined {
  const lines = text.split('\n')
  if (!place) return lines.slice(frontLines(text)).join('\n').trim()
  const at = placeLine(text, place)
  if (at === undefined) return undefined
  const lvl = levelOf(lines[at])
  let end = lines.length
  // (a `#` line inside a code block — a comment, not a heading)
  let fence = false
  for (let i = at + 1; i < lines.length; i++) {
    if (FENCE.test(lines[i])) fence = !fence
    if (fence) continue
    const l = levelOf(lines[i])
    if (lvl !== undefined ? l !== undefined && l <= lvl : !lines[i].trim()) {
      end = i
      break
    }
  }
  return lines.slice(at, end).join('\n').trim()
}
