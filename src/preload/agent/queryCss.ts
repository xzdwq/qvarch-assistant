import { isPlaywrightCss, parsePlaywrightCss, type Combinator, type CssPath, type CssStep, type CssTest, type NestingPseudo, type TextPseudo } from '../../shared/browser/playwrightCss'
import { visible } from '../recorder/domText'
import { oneLook, perLook } from '../recorder/oneLook'

/**
 * The elements a `page.locator(…)` selector finds: plain CSS — by the browser; with Playwright's pseudo-classes — by
 * hand, step by step, each thing asked of an element once a look (a page is tens of thousands of elements, and it
 * waits meanwhile); an XPath (`xpath=…`, `//…`) — by the browser too.
 */

const norm = (s: string | null | undefined) => String(s ?? '').replace(/\s+/g, ' ').trim()
const CODE = 'script, style, noscript'
/** An element's text with no code in it, made of its children's. */
const rawText = perLook((el: Element): string => {
  if (el.matches(CODE)) return ''
  let out = ''
  for (const n of el.childNodes) out += n instanceof Element ? rawText(n) : n instanceof Text ? n.data : ''
  return out
})
/** An element's text as Playwright compares it: an input button's — its caption; no code. */
const textIn = perLook((el: Element): string => (el instanceof HTMLInputElement ? (/^(submit|button|reset)$/.test(el.type) ? norm(el.value) : '') : norm(rawText(el))))
const lowerIn = perLook((el: Element): string => textIn(el).toLowerCase())
const holds = (el: Element, text: string) => lowerIn(el).includes(norm(text).toLowerCase())
/** The innermost element of those whose text is so. */
const innermost = (el: Element, so: (e: Element) => boolean) => so(el) && ![...el.children].some(so)
type TextTest = Extract<CssTest, { by: 'text' }>
const TEXT: Record<TextPseudo, (el: Element, t: TextTest) => boolean> = {
  'has-text': (el, t) => holds(el, t.text),
  text: (el, t) => innermost(el, (e) => holds(e, t.text)),
  'text-is': (el, t) => innermost(el, (e) => textIn(e) === norm(t.text)),
  'text-matches': (el, t) => {
    const re = new RegExp(t.text, t.flags.replace(/[gy]/g, ''))
    return innermost(el, (e) => re.test(textIn(e)))
  },
}
/** Seen, as Playwright counts it: something with no size (an empty span) is not. */
const seen = (el: Element) => {
  const { width, height } = el.getBoundingClientRect()
  return width > 0 && height > 0 && visible(el)
}
const any = (el: Element, list: CssPath[]) => list.some((p) => fits(el, p, p.length - 1))
const NESTED: Record<NestingPseudo, (el: Element, list: CssPath[]) => boolean> = {
  is: any,
  where: any,
  not: (el, list) => !any(el, list),
  has: (el, list) => list.some((p) => startsOf(el.getRootNode() as Document | ShadowRoot, p).has(el)),
}
const TESTS: { [B in CssTest['by']]: (el: Element, t: Extract<CssTest, { by: B }>) => boolean } = {
  text: (el, t) => TEXT[t.how](el, t),
  visible: seen,
  nested: (el, t) => NESTED[t.how](el, t.list),
}
const fitsStep = perLook((el: Element, s: CssStep): boolean => (!s.css || el.matches(s.css)) && s.tests.every((t) => (TESTS[t.by] as (el: Element, t: CssTest) => boolean)(el, t)))

/** The elements an element may stand to so: its ancestors, its parent, the one before it, the ones before it. */
function* before(el: Element, rel: Combinator): Generator<Element> {
  const up = rel === ' ' || rel === '>'
  for (let e = up ? el.parentElement : el.previousElementSibling; e; e = up ? e.parentElement : e.previousElementSibling) {
    yield e
    if (rel === '>' || rel === '+') return
  }
}
/** An element fits a path up to its step `i`. */
const fits: (el: Element, path: CssPath, i: number) => boolean = perLook((el, path, i) => {
  if (!fitsStep(el, path[i])) return false
  if (i === 0) return true
  for (const e of before(el, path[i].rel)) if (fits(e, path, i - 1)) return true
  return false
})
/** The elements a path leads to something from (`:has`): from its ends back, step by step. */
const startsOf = perLook((root: ParentNode, path: CssPath): Set<Element> => {
  let at: Iterable<Element> = root.querySelectorAll(path[path.length - 1].css || '*')
  for (let i = path.length - 1; i >= 0; i--) {
    const back = new Set<Element>()
    for (const el of at) {
      if (!fitsStep(el, path[i])) continue
      for (const e of before(el, path[i].rel)) {
        // (been there: the ones before it are in as well)
        if (back.has(e)) break
        back.add(e)
      }
    }
    at = back
  }
  return at as Set<Element>
})

const isElement = (n: Node | null): n is Element => n instanceof Element
/** By an XPath, from the root given. */
function byXPath(root: ParentNode, path: string): Element[] {
  const found = document.evaluate(path, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE)
  return Array.from({ length: found.snapshotLength }, (_, i) => found.snapshotItem(i)).filter(isElement)
}
/** By a selector with Playwright's pseudo-classes. */
function byPlaywrightCss(root: ParentNode, css: string): Element[] {
  const list = parsePlaywrightCss(css)
  const found = new Set(list.flatMap((p) => [...root.querySelectorAll(p[p.length - 1].css || '*')].filter((el) => fits(el, p, p.length - 1))))
  return list.length > 1 ? [...found].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)) : [...found]
}
/** What a selector finds under a root, in the page's order. */
export function queryCss(root: ParentNode, selector: string): Element[] {
  const src = selector.trim()
  const xpath = /^xpath=/.test(src) ? src.slice('xpath='.length) : /^(\/\/|\.\.)/.test(src) ? src : undefined
  // (inside an element `//` is looked for under it, as Playwright does)
  if (xpath !== undefined) return byXPath(root, root instanceof Document ? xpath : xpath.replace(/^\//, './'))
  const css = src.replace(/^css=/, '')
  return isPlaywrightCss(css) ? oneLook(() => byPlaywrightCss(root, css)) : [...root.querySelectorAll(css)]
}
