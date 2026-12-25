import type { WebContents } from 'electron'
import { wordAt } from '../shared/wordAt'

/**
 * Asked of the page by a right click: the text the click was on and the place in it — a field's (the click put its
 * caret there; never a password's), or a note's drawn text (its line, a cell, a paragraph). None — not over a text.
 */
const TEXT_THERE = (x: number, y: number): string => `(() => {
  const f = document.activeElement
  if (f && f.contains(document.elementFromPoint(${x}, ${y})) && typeof f.value === 'string') return f.type === 'password' ? null : { text: f.value, at: f.selectionStart ?? 0 }
  const p = document.caretPositionFromPoint(${x}, ${y})
  const node = p && p.offsetNode
  if (!node || node.nodeType !== 3) return null
  const near = document.createRange()
  near.selectNodeContents(node)
  if (![...near.getClientRects()].some((r) => ${x} >= r.left - 2 && ${x} <= r.right + 2 && ${y} >= r.top - 2 && ${y} <= r.bottom + 2)) return null
  const box = node.parentElement.closest('.cm-line, .md, td, li, p, pre')
  if (!box || !box.closest('.mde, .md')) return null
  near.setStart(box, 0)
  near.setEnd(node, p.offset)
  return { text: box.textContent, at: near.toString().length }
})()`

/** The word under a right click in the window's page (none — no text there). */
export async function wordAtPoint(wc: WebContents, x: number, y: number): Promise<string | undefined> {
  const there = (await wc.executeJavaScript(TEXT_THERE(Math.round(x), Math.round(y))).catch(() => null)) as { text: string; at: number } | null
  return there ? wordAt(there.text, there.at) : undefined
}
