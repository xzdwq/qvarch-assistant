import { retryDelay } from '@shared/transport/constants'
import { isGoneError, remapPath } from '@shared/vault'
import { remapHistory } from '@renderer/lib/boardHistory'
import { doc, docs, forgetUnder, moveDoc, rereadDoc, save, setText } from './noteDocs'
import { closeEverywhere, layout } from './paneLayout'
import { cancelTranscribe } from './transcription'
import { loadTree } from './vaultTreeStore'

/**
 * Open notes kept in step with what happens to their files: a rename / move followed, a change made outside
 * reloaded, a recording's line removed or its transcript put under it.
 */

/** Renamed / moved: open documents and tabs (and a board's undo history) follow. */
export function remap(from: string, to: string): void {
  remapHistory(from, to)
  for (const k of [...docs.keys()]) {
    const n = remapPath(k, from, to)
    if (n !== k) moveDoc(k, n)
  }
  for (const p of layout.panes) {
    for (const t of p.tabs) t.path = remapPath(t.path, from, to)
    if (p.active) p.active = remapPath(p.active, from, to)
  }
  layout.open = layout.open.map((x) => remapPath(x, from, to))
  for (const fn of remapListeners) fn(from, to)
}
const remapListeners = new Set<(from: string, to: string) => void>()
/** Told of every rename / move (what keeps a note's path for a while follows it); returns the way to stop. */
export function onRemap(fn: (from: string, to: string) => void): () => void {
  remapListeners.add(fn)
  return () => remapListeners.delete(fn)
}

/** Times a file that is there but cannot be read (busy) is asked for again. */
const BUSY_TRIES = 3
/**
 * Changed outside the app: the open notes are read again — unsaved typing is brought together with the change
 * (rereadDoc). A folder reported — all the open notes in it.
 */
export async function onOutside(paths: string[], tries = 0): Promise<void> {
  await loadTree().catch(() => undefined)
  for (const p of [...docs.keys()].filter((k) => paths.some((x) => k === x || k.startsWith(`${x}/`)))) {
    try {
      await rereadDoc(p)
    } catch (e) {
      if (!isGoneError(e)) {
        // busy, not allowed now: the note stays as it is, asked for again
        if (tries < BUSY_TRIES) setTimeout(() => void onOutside([p], tries + 1), retryDelay(tries + 1))
        continue
      }
      // deleted outside: its tab closes; what is typed and not written yet stays (its save makes the file again)
      const d = docs.get(p)
      if (d && d.text !== d.saved) continue
      closeEverywhere(p)
      forgetUnder(p)
    }
  }
}
// (heard while the app runs, whatever section is open: the AI and the shared folders work with the notes too)
window.qa.onVault((paths) => void onOutside(paths))

/** The line of a recording in a note's lines (-1 — not there). */
const recordingLine = (lines: string[], audio: string) => lines.findIndex((l) => l.trim() === `![[${audio}]]`)

/** "Delete the audio, keep the transcript": the recording's line goes, and with it the file. */
export async function dropAudio(path: string, audio: string): Promise<void> {
  cancelTranscribe(audio)
  const d = doc(path)
  const lines = d.text.split('\n')
  const i = recordingLine(lines, audio)
  if (i < 0) return
  lines.splice(i, 1)
  // no double blank line left behind
  if (i < lines.length && i > 0 && !lines[i].trim() && !lines[i - 1].trim()) lines.splice(i, 1)
  setText(path, lines.join('\n'))
  await save(path)
}
/** The transcript goes right under its recording (as plain text — it can be edited). */
export function putTranscript(path: string, audio: string, text: string): void {
  const d = doc(path)
  const lines = d.text.split('\n')
  const i = recordingLine(lines, audio)
  // the recording is no longer in the note: its text is not wanted
  if (i < 0) return
  lines.splice(i + 1, 0, text.trim() || '(тишина — ничего не распознано)', '')
  setText(path, lines.join('\n'))
}
