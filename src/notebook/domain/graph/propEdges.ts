import type { GraphEdge } from '../../../shared/notebook/graph'
import { DATE_VALUE, propsOf } from '../../../shared/notebook/noteProps'

/**
 * A note's properties as its edges: a value naming a note (`[[Имя]]`) — a link to it; a short text or a list item —
 * the property's value two notes may share (`status: в работе`). Tags are the tags' own edges; dates, numbers,
 * yes/no and long texts say nothing two notes share.
 */

/** A value longer than this is a text, not a shared value. */
const VALUE_MAX = 60
const WIKI = /\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g

export function propEdges(text: string): GraphEdge[] {
  const lines = text.split('\n')
  const lineOf = (key: string) => Math.max(0, lines.findIndex((l) => l.startsWith(`${key}:`)))
  const out: GraphEdge[] = []
  for (const p of propsOf(text)) {
    if (p.key.toLowerCase() === 'tags' || p.key.toLowerCase() === 'tag') continue
    const values = Array.isArray(p.value) ? p.value : typeof p.value === 'string' ? [p.value] : []
    const line = lineOf(p.key)
    for (const v of values) {
      const t = v.trim()
      const links = [...t.matchAll(WIKI)]
      if (links.length) {
        for (const m of links) out.push({ type: 'links', kind: 'note', name: m[1].trim().replace(/\.md$/i, '').toLowerCase(), label: m[1].trim(), line })
        continue
      }
      if (!t || t.length > VALUE_MAX || t.includes('\n') || DATE_VALUE.test(t)) continue
      out.push({ type: 'has', kind: 'prop', name: `${p.key}=${t}`.toLowerCase(), label: `${p.key}: ${t}`, line })
    }
  }
  return out
}
