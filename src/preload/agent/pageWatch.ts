import type { PageAgentAnswer, PageChanges, PageLayer } from '../../shared/browser/pageAgent'
import { UI } from '../../shared/browser/uiKits'
import { textOf, visible } from '../recorder/domText'
import { locatorFor } from '../recorder/locators'
import { describe, findAll, findOne, fullText } from './findByLocator'

/**
 * What an action changed in a page: what it showed is kept before (a mark), the page is let settle after (the DOM
 * quiet for a moment, no new busy sign), then the two are told apart — layers opened and closed (a dialog, a menu
 * with its items, a hint, a message), elements opened / closed, the address, the focus, the new text.
 */

/** The layers an action may open or close, by what they are (the first kind that fits names one). */
const LAYER_KINDS: ReadonlyArray<{ kind: string; sel: string }> = [
  { kind: 'dialog', sel: `${UI.dialog}, [aria-modal="true"]` },
  { kind: 'menu', sel: UI.menu },
  { kind: 'tooltip', sel: UI.tooltip },
  { kind: 'notice', sel: `${UI.notice}, [role="status"]` },
]
const LAYERS = LAYER_KINDS.map((k) => k.sel).join(', ')
/** A page's signs of loading. */
const BUSY = '[aria-busy="true"], [role="progressbar"]'
/** Attributes whose change is the page moving (class and style change with every animation frame — not counted). */
const MOVING_ATTRS = ['aria-expanded', 'aria-hidden', 'hidden', 'open', 'aria-busy', 'disabled']
/** A menu's items said at most. */
const ITEMS_MAX = 12
/** Pieces of new text said at most, and each at most this long. */
const ADDED_PIECES = 3
const PIECE_MAX = 160
/** A wait looks this often; a look that takes long — more seldom: the page is its own at least this many times longer. */
const LOOK_EVERY_MS = 200
const PAGE_SHARE = 4
/** A mark nobody asked about is dropped after this (its watcher with it). */
const MARK_TTL_MS = 120_000

type LayerSeen = Pick<PageLayer, 'kind' | 'name'>
interface Mark {
  url: string
  title: string
  layers: Map<Element, LayerSeen>
  expanded: Map<Element, string | null>
  focus: Element | null
  busy: number
  /** When the page last moved. */
  last: number
  added: Node[]
  removedChars: number
  watcher: MutationObserver
  ttl: ReturnType<typeof setTimeout>
}
const marks = new Map<string, Mark>()

/** The layers shown now, each once (a kit's wrapper and its ARIA dialog inside — the outer one). */
function shownLayers(): Element[] {
  const all = [...document.querySelectorAll(LAYERS)].filter(visible)
  return all.filter((l) => !all.some((o) => o !== l && o.contains(l) && kindOf(o) === kindOf(l)))
}
const kindOf = (el: Element) => LAYER_KINDS.find((k) => el.matches(k.sel))?.kind ?? 'layer'
/** A layer's name: its label, its title. */
function layerName(el: Element): string {
  const by = el.getAttribute('aria-labelledby')
  const labelled = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : ''
  const title = kindOf(el) === 'dialog' ? el.querySelector(UI.dialogTitle) : null
  return (el.getAttribute('aria-label') ?? (labelled.trim() || (title ? textOf(title, 60) : ''))).trim().slice(0, 80)
}
function layerOf(el: Element): PageLayer {
  const items = [...el.querySelectorAll(`${UI.option}, [role="option"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]`)].filter(visible)
  const names = items.slice(0, ITEMS_MAX).map((i) => fullText(i).slice(0, 60)).filter(Boolean)
  if (items.length > ITEMS_MAX) names.push(`…ещё ${items.length - ITEMS_MAX}`)
  return { kind: kindOf(el), name: layerName(el), text: fullText(el).slice(0, 300), ...(names.length ? { items: names } : {}), loc: locatorFor(el) }
}
const busyCount = () => [...document.querySelectorAll(BUSY)].filter(visible).length

/** What the page shows now kept under `id`; from now on its moves are watched. */
export function markPage(id: string): PageAgentAnswer<'mark'> {
  dropMark(id)
  const layers = new Map(shownLayers().map((l) => [l, { kind: kindOf(l), name: layerName(l) }] as const))
  const m: Mark = {
    url: location.href,
    title: document.title,
    layers,
    expanded: new Map([...document.querySelectorAll('[aria-expanded]')].map((e) => [e, e.getAttribute('aria-expanded')] as const)),
    focus: document.activeElement,
    busy: busyCount(),
    last: performance.now(),
    added: [],
    removedChars: 0,
    watcher: new MutationObserver((records) => {
      m.last = performance.now()
      for (const r of records) {
        if (r.type !== 'childList') continue
        m.added.push(...r.addedNodes)
        for (const d of r.removedNodes) m.removedChars += (d.textContent ?? '').trim().length
      }
    }),
    ttl: setTimeout(() => dropMark(id), MARK_TTL_MS),
  }
  m.watcher.observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: MOVING_ATTRS })
  marks.set(id, m)
  return { ok: true }
}
function dropMark(id: string): void {
  const m = marks.get(id)
  if (!m) return
  m.watcher.disconnect()
  clearTimeout(m.ttl)
  marks.delete(id)
}

/**
 * The page settled: no move for `quietMs` — counted from the wait's start at the earliest (a late answer to the
 * action, past the quiet since the mark, is still waited for) — and no busy sign more than at the mark; false — given
 * up at `maxMs`.
 */
function settled(m: Mark, quietMs: number, maxMs: number): Promise<boolean> {
  const start = performance.now()
  return new Promise((done) => {
    const tick = () => {
      const now = performance.now()
      if (now - Math.max(m.last, start) >= quietMs && busyCount() <= m.busy) return done(true)
      if (now - start >= maxMs) return done(false)
      setTimeout(tick, 50)
    }
    tick()
  })
}

/** The new text: the outermost nodes added and still shown, out of the layers just opened (those are told apart). */
function addedText(m: Mark, opened: Element[]): { pieces: string[]; chars: number } {
  const nodes = new Set(m.added.filter((n) => n.isConnected && !opened.some((l) => l.contains(n))))
  // (looked for among its ancestors, not among all the others: a board drawn anew is tens of thousands of nodes)
  const inside = (n: Node): boolean => {
    for (let p = n.parentNode; p; p = p.parentNode) if (nodes.has(p)) return true
    return false
  }
  const top = [...nodes].filter((n) => !inside(n))
  const texts = top
    .map((n) => (n instanceof Element ? (visible(n) ? fullText(n) : '') : n.parentElement && visible(n.parentElement) ? (n.textContent ?? '').replace(/\s+/g, ' ').trim() : ''))
    .filter((t) => t.length >= 2)
  return { pieces: texts.slice(0, ADDED_PIECES).map((t) => (t.length > PIECE_MAX ? `${t.slice(0, PIECE_MAX)}…` : t)), chars: texts.reduce((n, t) => n + t.length, 0) }
}

/** The target's own hint: its title (the browser's tooltip, not in the DOM) or the text it is described by. */
function hintOf(locator: string): string | undefined {
  const f = findOne(locator)
  if ('error' in f) return undefined
  const by = f.el.getAttribute('aria-describedby')
  const described = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim() : ''
  const title = f.el.closest('[title]')?.getAttribute('title')?.trim()
  return described || (title ? `${title} (подсказка браузера, title)` : undefined)
}

/** What changed since the mark, once the page settled (the mark is used up). */
export async function changesSince(id: string, quietMs: number, maxMs: number, target?: string): Promise<PageAgentAnswer<'changes'>> {
  const m = marks.get(id)
  if (!m) return { error: 'Нет отметки страницы (страница сменилась?) — изменения не прослежены' }
  const calm = await settled(m, quietMs, maxMs)
  dropMark(id)
  const now = shownLayers()
  const opened = now.filter((l) => !m.layers.has(l))
  const added = addedText(m, opened)
  const active = document.activeElement
  const hint = target ? hintOf(target) : undefined
  const c: PageChanges = {
    settled: calm,
    ...(location.href !== m.url ? { url: location.href } : {}),
    ...(document.title !== m.title ? { title: document.title } : {}),
    appeared: opened.map(layerOf),
    gone: [...m.layers].filter(([l]) => !now.includes(l)).map(([, seen]) => seen),
    toggled: [...m.expanded].filter(([e, was]) => e.isConnected && e.getAttribute('aria-expanded') !== was).map(([e]) => ({ what: describe(e), open: e.getAttribute('aria-expanded') === 'true' })),
    added: added.pieces,
    addedChars: added.chars,
    removedChars: m.removedChars,
    ...(active && active !== m.focus && active !== document.body ? { focus: describe(active) } : {}),
    ...(hint ? { hint } : {}),
  }
  return c
}

/** Until a text / an element is there (or gone), at most `maxMs`: whether it came, how long it took. */
export function waitFor(cmd: { text?: string; locator?: string; gone: boolean; maxMs: number }): Promise<PageAgentAnswer<'wait'>> | PageAgentAnswer<'wait'> {
  const want = (cmd.text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (cmd.locator) {
    const probe = findAll(cmd.locator)
    if ('error' in probe) return probe
  }
  const there = (): boolean => {
    if (want) return document.body.innerText.replace(/\s+/g, ' ').toLowerCase().includes(want)
    if (cmd.locator) {
      const r = findAll(cmd.locator)
      return !('error' in r) && r.els.some(visible)
    }
    return true
  }
  const start = performance.now()
  return new Promise((done) => {
    const tick = () => {
      const at = performance.now()
      const ms = Math.round(at - start)
      if (there() !== cmd.gone) return done({ ok: true, ms })
      if (ms >= cmd.maxMs) return done({ ok: false, ms })
      setTimeout(tick, Math.max(LOOK_EVERY_MS, (performance.now() - at) * PAGE_SHARE))
    }
    tick()
  })
}
