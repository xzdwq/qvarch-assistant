import type { PageAgentAnswer, ScrollTo } from '../../shared/browser/pageAgent'
import { describe, findOne } from './findByLocator'

/**
 * A page scrolled for an AI agent: the page itself, or the box that scrolls in it (an app's main pane — the page
 * does not scroll there), or the box an element is in. Scrolled at once (a site's smooth scrolling aside), as a
 * person's scrolling tells the page (scroll events: lazy parts load).
 */

/** A box that scrolls by itself (its content taller than it, and it lets it scroll). */
const scrolls = (el: Element) => el.scrollHeight > el.clientHeight + 2 && /(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY)
/** The page's own scroll, when it scrolls at all. */
function documentScroll(): Element | undefined {
  const doc = document.scrollingElement ?? document.documentElement
  const locked = [document.documentElement, document.body].some((e) => getComputedStyle(e).overflowY === 'hidden')
  return doc.scrollHeight > doc.clientHeight + 2 && !locked ? doc : undefined
}
/** What scrolls the page: the page itself, else its biggest scroll box (an app keeps the page still, its pane scrolls). */
function pageScroller(): Element {
  const doc = documentScroll()
  if (doc) return doc
  let best: Element | undefined
  let area = 0
  for (const el of document.querySelectorAll('body *')) {
    if (el.scrollHeight <= el.clientHeight + 2 || !scrolls(el)) continue
    const r = el.getBoundingClientRect()
    if (r.width * r.height > area) [best, area] = [el, r.width * r.height]
  }
  return best ?? document.scrollingElement ?? document.documentElement
}
/** The box an element scrolls in: its nearest scrolling ancestor (itself too), else the page's. */
function boxOf(el: Element): Element {
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) if (scrolls(e)) return e
  return pageScroller()
}

/** Where each scroll goes, from where a box is. */
const TOP_OF: Record<ScrollTo, (b: Element) => number> = {
  bottom: (b) => b.scrollHeight,
  top: () => 0,
  down: (b) => b.scrollTop + b.clientHeight * 0.85,
  up: (b) => b.scrollTop - b.clientHeight * 0.85,
}

/** A scroll: the page / the element's box to `to`; an element with no `to` — brought into view. */
export function scrollPage(locator?: string, to?: ScrollTo): PageAgentAnswer<'scroll'> {
  const f = locator ? findOne(locator) : undefined
  if (f && 'error' in f) return f
  const box = f ? boxOf(f.el) : pageScroller()
  if (f && !to) f.el.scrollIntoView({ block: 'center', behavior: 'instant' })
  else box.scrollTo({ top: TOP_OF[to ?? 'down'](box), behavior: 'instant' })
  const doc = box === (document.scrollingElement ?? document.documentElement)
  return {
    where: doc ? 'страница' : describe(box),
    top: Math.round(box.scrollTop),
    height: box.scrollHeight,
    view: box.clientHeight,
    atStart: box.scrollTop <= 1,
    atEnd: box.scrollTop + box.clientHeight >= box.scrollHeight - 2,
  }
}
