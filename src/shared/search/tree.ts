import type { SearchRow } from './rows'

/** Rows that are a tree (the bookmarks): each after its folder, `depth` deeper. */

/** The rows seen: what is inside a folder not opened is not. */
export function seenRows(rows: readonly SearchRow[], opened: ReadonlySet<string>): SearchRow[] {
  let shutAt = Infinity
  return rows.filter((r) => {
    const depth = r.depth ?? 0
    if (depth > shutAt) return false
    shutAt = r.folder && !opened.has(r.key) ? depth : Infinity
    return true
  })
}
/** The folder a row is in (none — it is in none). */
export function folderOfRow(rows: readonly SearchRow[], key: string): SearchRow | undefined {
  const at = rows.findIndex((r) => r.key === key)
  const depth = rows[at]?.depth ?? 0
  return rows.slice(0, Math.max(0, at)).reverse().find((r) => r.folder && (r.depth ?? 0) < depth)
}
