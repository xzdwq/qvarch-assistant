/**
 * The notes tree walked by the keys, as a file explorer is: ↑ / ↓ — the row above / below, Home / End — the first /
 * the last, → — a folder unfolded (unfolded — into it), ← — folded (folded or a file — up to its folder), Enter — a
 * note opened / a folder folded or unfolded. Only the rows shown count (a folded folder's insides are not there).
 */

/** A row as the keys see it. */
export interface NavRow {
  path: string
  dir: boolean
  depth: number
  /** A folder unfolded. */
  open: boolean
}
/** What a key does: the focus moved, a folder unfolded / folded, a row activated (opened). */
export interface TreeNavAct {
  focus?: string
  unfold?: string
  fold?: string
  activate?: string
}

/** The keys the tree takes. */
export const TREE_NAV_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowRight', 'ArrowLeft', 'Enter'] as const
export type TreeNavKey = (typeof TREE_NAV_KEYS)[number]
export const isTreeNavKey = (k: string): k is TreeNavKey => (TREE_NAV_KEYS as readonly string[]).includes(k)

/** What `key` does with the focus on `focus` (none — no row chosen: ↓ / Home take the first, ↑ / End the last). */
export function treeNav(rows: readonly NavRow[], focus: string | undefined, key: TreeNavKey): TreeNavAct | undefined {
  if (!rows.length) return undefined
  const i = focus === undefined ? -1 : rows.findIndex((r) => r.path === focus)
  const at = (j: number): TreeNavAct => ({ focus: rows[Math.max(0, Math.min(rows.length - 1, j))].path })
  const row = i >= 0 ? rows[i] : undefined
  switch (key) {
    case 'ArrowDown':
      return at(i + 1)
    case 'ArrowUp':
      return at(i < 0 ? rows.length - 1 : i - 1)
    case 'Home':
      return at(0)
    case 'End':
      return at(rows.length - 1)
    case 'ArrowRight':
      if (!row?.dir) return undefined
      if (!row.open) return { unfold: row.path }
      return rows[i + 1] && rows[i + 1].depth > row.depth ? at(i + 1) : undefined
    case 'ArrowLeft': {
      if (!row) return undefined
      if (row.dir && row.open) return { fold: row.path }
      for (let j = i - 1; j >= 0; j--) if (rows[j].depth < row.depth) return at(j)
      return undefined
    }
    case 'Enter':
      return row ? (row.dir ? (row.open ? { fold: row.path } : { unfold: row.path }) : { activate: row.path }) : undefined
  }
}

/** The folders a path is in, outermost first («a/b/c.md» → «a», «a/b»). */
export function foldersOf(path: string): string[] {
  const parts = path.split('/').slice(0, -1)
  return parts.map((_, k) => parts.slice(0, k + 1).join('/'))
}
