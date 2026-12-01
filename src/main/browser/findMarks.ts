import type { WebContents } from 'electron'
import { FIND_MARK } from '../../shared/browser/pageMarks'

/**
 * The search's marks at the page's scrollbar (Ctrl+F), as a browser draws them: where every match is along the page,
 * the one shown in its own colour. Drawn by a script in a world of its own (the page's scripts neither see nor break
 * it) as a layer over the scrollbar that takes no clicks; the scroller is the one most matches are in — the page
 * itself or a panel of it scrolling by itself. Positions are found once per text and page height; a step to the next
 * match only recolours. A new page — the layer is gone with the old one.
 */
const FIND_WORLD = 1207
/** Matches looked for at most (a huge page: the marks of the first ones). */
const MAX_MATCHES = 3000

const SCRIPT = String.raw`
(() => {
  const S = (window.__qaFind ||= {})
  const ID = '__qa-find-marks'
  const drop = () => { document.getElementById(ID)?.remove(); S.cache = undefined }
  if (!S.onResize) {
    S.onResize = () => { clearTimeout(S.timer); S.timer = setTimeout(() => S.text && (S.cache = undefined, S.draw()), 150) }
    addEventListener('resize', S.onResize)
  }
  S.draw = () => {
    const text = S.text, C = S.colors
    if (!text) return drop()
    const docEl = document.scrollingElement || document.documentElement
    const key = text + '|' + docEl.scrollHeight + '|' + innerWidth + 'x' + innerHeight
    if (!S.cache || S.cache.key !== key) S.cache = { key, ...measure(text, S.max) }
    paint(S.cache, S.active, C)
  }
  // the page's text in order (one string), each match's place along its scroller
  function measure(text, max) {
    const needle = text.toLowerCase()
    const own = document.getElementById(ID)
    const skip = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/
    const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !skip.test(n.parentElement.tagName) && !(own && own.contains(n)) ? 1 : 2),
    })
    const nodes = [], starts = []
    let all = ''
    for (let n; (n = walker.nextNode()) && all.length < 2e7; ) { nodes.push(n); starts.push(all.length); all += n.data.toLowerCase() }
    const nodeAt = (i) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= i) lo = m; else hi = m - 1 } return lo }
    const scrollers = new Map()
    const scrollerOf = (el) => {
      const path = []
      let found = null
      for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        if (scrollers.has(e)) { found = scrollers.get(e); break }
        path.push(e)
        const oy = getComputedStyle(e).overflowY
        if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && e.scrollHeight > e.clientHeight + 1) { found = e; break }
      }
      for (const e of path) scrollers.set(e, found)
      return found
    }
    const marks = []
    const range = document.createRange()
    for (let i = all.indexOf(needle), k = 0; i >= 0 && k < max; i = all.indexOf(needle, i + needle.length), k++) {
      const ni = nodeAt(i), node = nodes[ni], off = Math.min(i - starts[ni], node.data.length - 1)
      if (off < 0) continue
      range.setStart(node, off)
      range.setEnd(node, off + 1)
      const r = range.getBoundingClientRect()
      // (a hidden match: no box — Chromium skips it too)
      if (!r.width && !r.height) { marks.push(null); continue }
      const sc = scrollerOf(node.parentElement)
      marks.push({ sc, y: sc ? r.top - sc.getBoundingClientRect().top - sc.clientTop + sc.scrollTop : r.top + scrollY })
    }
    // the scroller with most matches (the page counts only when it scrolls)
    const docEl = document.scrollingElement || document.documentElement
    const pageScrolls = docEl.scrollHeight > innerHeight + 1
    const count = new Map()
    for (const m of marks) if (m && (m.sc || pageScrolls)) count.set(m.sc, (count.get(m.sc) || 0) + 1)
    let sc, best = 0
    for (const [s, n] of count) if (n > best) { best = n; sc = s }
    if (sc === undefined) return { track: null, marks }
    return { track: trackOf(sc, docEl), sc, marks }
  }
  // the scrollbar's place on the screen and the height scrolled
  function trackOf(sc, docEl) {
    if (!sc) {
      const bar = innerWidth - docEl.clientWidth
      return trackBox(0, 0, innerWidth, innerHeight, bar, docEl.scrollHeight)
    }
    const r = sc.getBoundingClientRect()
    const bar = sc.offsetWidth - sc.clientWidth - sc.clientLeft * 2
    return trackBox(r.top + sc.clientTop, r.left, r.left + sc.clientLeft + sc.clientWidth + Math.max(0, bar), sc.clientHeight, bar, sc.scrollHeight)
  }
  function trackBox(top, left, right, height, bar, full) {
    // a classic scrollbar has its arrows at both ends: the marks go between them; none (an overlay one) — a strip
    const w = bar > 0 ? bar : 6
    const inset = bar >= 10 ? bar : 0
    return { top: top + inset, left: right - w, width: w, height: Math.max(0, height - inset * 2), full }
  }
  function paint(c, active, C) {
    let host = document.getElementById(ID)
    if (!c.track || !c.track.height) return void host?.remove()
    if (!host) {
      host = document.createElement('div')
      host.id = ID
      host.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;margin:0;padding:0;border:0;background:none'
      S.root = host.attachShadow({ mode: 'closed' })
      ;(document.body || document.documentElement).appendChild(host)
    }
    const t = c.track
    Object.assign(host.style, { top: t.top + 'px', left: t.left + 'px', width: t.width + 'px', height: t.height + 'px' })
    let html = ''
    c.marks.forEach((m, i) => {
      if (!m || m.sc !== c.sc) return
      const top = Math.min(t.height - 3, Math.max(0, (m.y / t.full) * t.height - 1))
      const on = i === active - 1
      html += '<i style="position:absolute;left:0;right:0;top:' + top.toFixed(1) + 'px;height:' + (on ? 4 : 3) + 'px;background:' + (on ? C.active : C.match) + ';box-shadow:0 0 0 .5px ' + C.edge + ';' + (on ? 'z-index:1' : '') + '"></i>'
    })
    S.root.innerHTML = html
  }
  S.drop = drop
})()
`

/** The marks of a search drawn (`text` '' — taken off), `active` — the shown match, from 1. */
export function showFindMarks(wc: WebContents, text: string, active: number): void {
  if (wc.isDestroyed()) return
  const set = `Object.assign(window.__qaFind, ${JSON.stringify({ text, active, max: MAX_MATCHES, colors: FIND_MARK })}); window.__qaFind.draw()`
  void wc.executeJavaScriptInIsolatedWorld(FIND_WORLD, [{ code: `${SCRIPT};${set}` }]).catch(() => undefined)
}

/** The text selected on the page (in a field too), as one line to search; '' — none. */
export async function selectedText(wc: WebContents): Promise<string> {
  if (wc.isDestroyed()) return ''
  const code = `(() => {
    const a = document.activeElement
    const s = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && typeof a.selectionStart === 'number' ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection() || '')
    return s
  })()`
  const raw = (await wc.executeJavaScriptInIsolatedWorld(FIND_WORLD, [{ code }]).catch(() => '')) as unknown
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
}
