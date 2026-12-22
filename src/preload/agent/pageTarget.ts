import type { PageAgentAnswer } from '../../shared/browser/pageAgent'
import { UI } from '../../shared/browser/uiKits'
import { describe, findOne } from './findByLocator'

/** A layer that may lie over an element (what to name when something covers it). */
const OVERLAYS = `${UI.dialog}, ${UI.menu}, ${UI.notice}, ${UI.tooltip}, [aria-modal="true"]`

/** «(первый из N)» when a locator found several. */
const ofMany = (count: number) => (count > 1 ? ` (первый из ${count})` : '')

/** A point of the element in the viewport to press at: its first box's middle, or none (no size — not shown). */
function pointOf(el: Element): { x: number; y: number } | undefined {
  const box = [...el.getClientRects()].find((r) => r.width >= 1 && r.height >= 1)
  if (!box) return undefined
  // (inside the viewport: a long element's middle may be off the screen — its visible part's middle then)
  const left = Math.max(box.left, 0)
  const right = Math.min(box.right, innerWidth)
  const top = Math.max(box.top, 0)
  const bottom = Math.min(box.bottom, innerHeight)
  if (right - left < 1 || bottom - top < 1) return undefined
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) }
}

/**
 * The element of a locator brought into view, and where a person would press it; what lies over it there — named
 * (a dialog, a menu…), as the press would go to that instead.
 */
export function targetOf(locator: string): PageAgentAnswer<'target'> {
  const f = findOne(locator)
  if ('error' in f) return f
  const { el, count } = f
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
  const at = pointOf(el)
  const what = describe(el) + ofMany(count)
  if (!at) return { error: `${what}: не виден (нет размера или вне экрана) — раскрой то, что его скрывает, или прокрути (page_scroll)` }
  const hit = document.elementFromPoint(at.x, at.y)
  // the press lands on it or inside it (its icon, its text), or on what holds it (a label of a hidden input)
  const lands = !hit || hit === el || el.contains(hit) || hit.contains(el)
  return { ...at, what, ...(lands ? {} : { covered: describe(hit.closest(OVERLAYS) ?? hit) }) }
}

/** A <select>'s option by its text (exact first, then a part of it, any case). */
function optionOf(sel: HTMLSelectElement, text: string): HTMLOptionElement | undefined {
  const opts = [...sel.options]
  const t = text.trim().toLowerCase()
  return opts.find((o) => o.text.trim().toLowerCase() === t) ?? opts.find((o) => o.text.toLowerCase().includes(t)) ?? opts.find((o) => o.value === text)
}

/**
 * The element of a locator focused, its text selected (typing replaces it; `keep` — not selected: keys go where the
 * caret is); a <select> — its option picked by text instead (typing means nothing there), as a person's pick tells the
 * page (input, change).
 */
export function focusOn(locator: string, choose?: string, keep = false): PageAgentAnswer<'focus'> {
  const f = findOne(locator)
  if ('error' in f) return f
  const { el, count } = f
  const what = describe(el) + ofMany(count)
  el.scrollIntoView({ block: 'center', behavior: 'instant' })
  if (el instanceof HTMLSelectElement && choose !== undefined) {
    const o = optionOf(el, choose)
    if (!o) return { error: `${what}: нет варианта «${choose}» — есть: ${[...el.options].map((x) => x.text.trim()).filter(Boolean).slice(0, 20).join(' · ')}` }
    el.value = o.value
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return { what, chose: o.text.trim() }
  }
  ;(el as HTMLElement).focus()
  if (keep) return { what }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select()
  else if ((el as HTMLElement).isContentEditable) document.execCommand('selectAll')
  return { what }
}
