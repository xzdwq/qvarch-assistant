import { computed } from 'vue'
import type { VaultNode } from '@shared/vault'
import type { PropValue } from '@shared/notebook/noteProps'
import type { QueryNote } from '@shared/notebook/noteQuery'
import { headTagsOf, propsOfNode } from './treeFacts'
import { tree } from './vaultTreeStore'

/**
 * The notebook's notes with their properties (the tree's, an open note's as typed): what collections look through
 * and what the properties' panel offers (the keys and the values the other notes have).
 */

const walk = (ns: readonly VaultNode[], out: VaultNode[]): VaultNode[] => {
  for (const n of ns) if (n.dir) walk(n.children ?? [], out)
  else if (!n.board && n.path.endsWith('.md')) out.push(n)
  return out
}
/** Every note, with its properties, tags and times. */
export const queryNotes = computed((): QueryNote[] =>
  walk(tree.value, []).map((n) => {
    const props = propsOfNode(n)
    const fromProps = Array.isArray(props.tags) ? props.tags : []
    return { path: n.path, name: n.name, mtime: n.mtime, ctime: n.ctime, props, tags: [...new Set([...headTagsOf(n), ...fromProps].map((t) => t.toLowerCase()))] }
  }),
)

/** The folders that have notes (for a collection's folder). */
export const noteFolders = computed((): string[] => [...new Set(queryNotes.value.map((n) => n.path.split('/').slice(0, -1).join('/')).filter(Boolean))].sort())
/** The tags the notes have (the most used first). */
export const noteTags = computed((): string[] => {
  const count = new Map<string, number>()
  for (const n of queryNotes.value) for (const t of n.tags) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).map(([t]) => t)
})

const textsOf =(v: PropValue): string[] => (Array.isArray(v) ? v : typeof v === 'string' && v && !v.includes('\n') ? [v] : [])
/** The property keys in use (the most used first). */
export const propKeys = computed((): string[] => {
  const count = new Map<string, number>()
  for (const n of queryNotes.value) for (const k of Object.keys(n.props)) count.set(k, (count.get(k) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k)
})
/** The values a property has in the notes (text and list items, each once, the most used first). */
export function propValues(key: string): string[] {
  const count = new Map<string, number>()
  for (const n of queryNotes.value) if (Object.hasOwn(n.props, key)) for (const v of textsOf(n.props[key])) count.set(v, (count.get(v) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).map(([v]) => v)
}
