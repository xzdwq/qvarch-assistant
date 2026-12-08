import { shallowRef } from 'vue'
import { HIDDEN_FOR_MODEL, hiddenLeaves, isHiddenPath, maskValue, patternsUnder, SecretMask } from '../../shared/notebook/hiddenFields'
import { isRunnableKind } from '../blocks/specs'
import type { BlockInfo } from '../domain/blockInfo'
import { fencedBlocksOf } from '../domain/noteBlocks'
import { noteSource } from './noteSource'
import { BLOCK_RUNNERS } from './runners'
import { loadedNoteRun, loadedNotePaths, onRunsChanged } from './runStore'
import type { BlockRun, NoteRun } from './runTypes'

/**
 * The notes' hidden values (blocks with `hide`): what each gives masked by its patterns before the AI reads it, and
 * the hidden texts themselves (in memory only) — looked for in every other text the AI is given.
 */

/** A block's run as the AI reads it: its own hidden fields masked (its value, an answer's body and headers, rows). */
export function maskRun(r: BlockRun, patterns: readonly string[], mark = HIDDEN_FOR_MODEL): BlockRun {
  const out: BlockRun = { ...r }
  if (r.hasValue) out.value = maskValue(r.value, patterns, mark)
  if (r.response) {
    const body = patternsUnder(patterns, 'body')
    out.response = {
      ...r.response,
      body: body === 'all' ? String(maskValue(r.response.body, [], mark)) : String(maskValue(r.response.body, body, mark)),
      headers: r.response.headers.map(([k, v]) => [k, isHiddenPath(['headers', k], patterns) ? mark : v]),
    }
  }
  if (r.table) {
    const cols = r.table.columns.map((c) => c.name)
    out.table = { ...r.table, rows: r.table.rows.map((row) => row.map((cell, i) => (cell !== null && isHiddenPath([cols[i] ?? ''], patterns) ? mark : cell))) }
  }
  return out
}

/** The hidden texts of a note: each hiding block's value (published, or what its last run gave) by its patterns. */
export function noteHiddenLeaves(text: string, n: NoteRun): string[] {
  const out: string[] = []
  for (const b of fencedBlocksOf(text)) {
    const p = b.info.hide
    if (!p) continue
    const published = b.info.name ? n.ctx[b.info.name]?.value : undefined
    if (published !== undefined) hiddenLeaves(published, p, [], false, out)
    const run = n.runs[b.key]
    if (run && isRunnableKind(b.kind)) hiddenLeaves(BLOCK_RUNNERS[b.kind].resultOf(run), p, [], false, out)
  }
  return out
}

/** (a ref: the screen's masks follow it) */
const mask = shallowRef(new SecretMask([]))
const listeners: Array<(secrets: string[]) => void> = []
let secrets: string[] = []

/** The hidden texts found now, as a mask for any text. */
export const hiddenMask = (): SecretMask => mask.value
/** Who is told the hidden texts when they change (the main process — the AI's tools and turns mask by them). */
export const onHiddenChanged = (fn: (secrets: string[]) => void): void => void listeners.push(fn)

/** The hidden texts gathered anew over the notes in memory (their texts from the window's source). */
export async function refreshHidden(): Promise<SecretMask> {
  const src = noteSource()
  if (!src) return mask.value
  const all = new Set<string>()
  for (const path of loadedNotePaths()) {
    const n = loadedNoteRun(path)
    if (!n) continue
    const text = await src.text(path).catch(() => '')
    if (text.includes('hide')) for (const s of noteHiddenLeaves(text, n)) all.add(s)
  }
  const next = [...all].sort()
  if (next.length === secrets.length && next.every((s, i) => s === secrets[i])) return mask.value
  secrets = next
  mask.value = new SecretMask(next)
  for (const fn of listeners) fn(next)
  return mask.value
}

/** A block's run as the AI reads it: its own hidden fields, then every hidden text of the notes. */
export const runForModel = (r: BlockRun, info: BlockInfo): BlockRun => mask.value.value(info.hide ? maskRun(r, info.hide) : r)

const REFRESH_MS = 400
let timer: ReturnType<typeof setTimeout> | undefined
let watching = false
/** Kept up to date as the notes' runs change. */
export function watchHidden(): void {
  if (watching) return
  watching = true
  onRunsChanged(() => {
    clearTimeout(timer)
    timer = setTimeout(() => void refreshHidden(), REFRESH_MS)
  })
}
