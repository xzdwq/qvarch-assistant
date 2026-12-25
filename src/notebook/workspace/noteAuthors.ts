import { reactive } from 'vue'
import { agentLineMarks, followMarks, keptOfMarks, marksAfterAgent, marksOfKept, type AgentLines, type LineMarks } from '@shared/notebook/agentLines'
import { isSafePath } from '@shared/safe/safePath'
import { withLf } from '@shared/textSplice'
import type { LineAuthor } from '@shared/transport/sharedText'
import { doc } from './noteDocs'
import { agentWrote, sharedDocOfPath, sharedTick } from './sharedDocs'
import { sharedLineAuthors } from './sharedPlaces'

/**
 * Who wrote each line of a note: a shared note — by its edits' marks (a person, or their AI agent); a personal one —
 * the lines its owner's agents wrote, by their places (agentLines): the marks follow each edit of the note, a line
 * changed since is the owner's own again.
 */
interface Followed {
  /** The text the marks are of. */
  text: string
  marks: LineMarks
  /** The record as last written. */
  written: string
}
/** (plain: brought up to the text while it is read; `version` tells the readers it changed) */
const followed = new Map<string, Followed>()
const version = reactive(new Map<string, number>())
const loading = new Map<string, Promise<Followed>>()
const bump = (path: string) => version.set(path, (version.get(path) ?? 0) + 1)
const SAVE_MS = 1000
const saving = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * A note's marks read once, by its text now (`textNow`: a mark holds while its line's text is the one marked; the
 * text — never an unread note's empty one, its record would be lost).
 */
function load(path: string, textNow: () => string): Promise<Followed> {
  const was = followed.get(path)
  if (was) return Promise.resolve(was)
  const l =
    loading.get(path) ??
    window.qa
      .vaultAgentLines(path)
      .catch((): AgentLines => ({}))
      .then((kept) => {
        const text = textNow()
        const f = followed.get(path) ?? { text, marks: marksOfKept(text, kept), written: JSON.stringify(kept) }
        followed.set(path, f)
        loading.delete(path)
        bump(path)
        // (an old record — by hashes — written anew by places)
        saveSoon(path)
        return f
      })
  loading.set(path, l)
  return l
}
/** The marks brought up to a text (the person's edits since: each mark with its line). */
function follow(f: Followed, path: string, text: string): void {
  if (f.text === text) return
  f.marks = followMarks(f.text, text, f.marks)
  f.text = text
  saveSoon(path)
}
/** The record written a moment after the edits (only when it changed). */
function saveSoon(path: string): void {
  clearTimeout(saving.get(path))
  saving.set(
    path,
    setTimeout(() => {
      saving.delete(path)
      const f = followed.get(path)
      if (!f) return
      const kept = keptOfMarks(f.text, f.marks)
      const s = JSON.stringify(kept)
      if (s === f.written) return
      f.written = s
      void window.qa.vaultSetAgentLines(path, kept).catch(() => undefined)
    }, SAVE_MS),
  )
}

/** A personal note's agents' lines forgotten here (its metadata was cleared). */
export function forgetAgentLines(path: string): void {
  clearTimeout(saving.get(path))
  const f = followed.get(path)
  if (f) Object.assign(f, { marks: new Map(), written: '{}' })
  bump(path)
}

/** Each line's author (0-based line); none known — an empty map. */
export function lineAuthorsOf(path: string): Map<number, LineAuthor> {
  // (one person's only; nothing of it is kept among the notes' records)
  if (isSafePath(path)) return new Map()
  void sharedTick.n
  const shared = sharedLineAuthors(path)
  if (shared) return shared
  const d = doc(path)
  void version.get(path)
  if (!d.loaded) return new Map()
  const f = followed.get(path)
  if (!f) return void load(path, () => d.text), new Map()
  follow(f, path, d.text)
  return new Map([...agentLineMarks(d.text, f.marks)].map(([line, agent]) => [line, { agent }]))
}

/** An AI agent wrote a note (its text before and after): the lines it put in are marked as its. */
export async function markAgentWrite(path: string, before: string, written: string, agent: string): Promise<void> {
  // (its line ends as the note keeps them)
  const after = withLf(written)
  if (sharedDocOfPath(path)) return agentWrote(path, after, agent)
  const f = await load(path, () => before)
  follow(f, path, before)
  f.marks = marksAfterAgent(f.marks, before, after, agent)
  f.text = after
  bump(path)
  saveSoon(path)
}
