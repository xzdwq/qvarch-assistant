import { existingNote } from '../../shared/agent/notePaths'
import { filesOf, type VaultNode } from '../../shared/vault'

/** A tool's arguments read: a required text, an optional one, a note's path. */
export const str = (v: unknown, name: string, max = 500_000) => {
  if (typeof v !== 'string' || !v.length) throw new Error(`Нужен параметр ${name}`)
  return v.slice(0, max)
}
export const opt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
/** Where a long text's part begins (a reading tool's `offset`): none or nonsense — the start. */
export const offsetArg = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
/** A note that must be there, by the path (or the name) given: not found or ambiguous — said back to the agent. */
export const noteArg = (tree: () => VaultNode[], v: unknown): string => {
  const r = existingNote(str(v, 'path', 1000), filesOf(tree()))
  if ('error' in r) throw new Error(r.error)
  return r.path
}
