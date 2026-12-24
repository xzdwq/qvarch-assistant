import { parseLocator, type LocatorStep } from '../../shared/browser/locator'
import { HIDDEN, nameOf, roleOf, visible } from '../recorder/domText'
import { queryCss } from './queryCss'

/**
 * The elements a locator leads to, as Playwright would find them (near enough): the steps of the locator page_look
 * writes (or plain text) followed in the page — roles by ARIA and tag, names as the recorder reads them. Elements
 * inside iframes are not reached.
 */

/** The roles an element has by its tag alone (the recorder's roleOf knows the actable ones; reading needs these too). */
const TAG_ROLES: Record<string, string> = {
  H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading',
  IMG: 'img', LI: 'listitem', UL: 'list', OL: 'list', TR: 'row', TD: 'cell', TH: 'columnheader', TABLE: 'table',
  DIALOG: 'dialog', OPTION: 'option', NAV: 'navigation', ARTICLE: 'article', MAIN: 'main', FORM: 'form',
}
/** An element's role: its ARIA or actable one, else its tag's. */
export const roleIn = (el: Element): string | undefined => roleOf(el) ?? TAG_ROLES[el.tagName]

const norm = (s: string | null | undefined) => String(s ?? '').replace(/\s+/g, ' ').trim()
/** A name / text matches: exactly (spaces aside), or as a part in any case — as Playwright does. */
const same = (a: string, b: string, exact?: boolean) => (exact ? norm(a) === norm(b) : norm(a).toLowerCase().includes(norm(b).toLowerCase()))
/** An element's whole text (its name may be longer than the recorder reads). */
export const fullText = (el: Element) => norm((el as HTMLElement).innerText ?? el.textContent)
/** An element's accessible name for a role, as long as it is. */
const fullName = (el: Element, role: string) => nameOf(el, role) || fullText(el)

const all = (roots: ParentNode[], sel: string) => roots.flatMap((r) => [...r.querySelectorAll(sel)])
/** The innermost elements holding a text (not their parents too): by their text content first — no layout read. */
function byText(roots: ParentNode[], text: string, exact?: boolean): Element[] {
  const want = norm(text).toLowerCase()
  const hits = all(roots, '*').filter((e) => !e.matches(HIDDEN) && norm(e.textContent).toLowerCase().includes(want) && same(fullText(e), text, exact))
  return hits.filter((e) => !hits.some((o) => o !== e && e.contains(o)))
}
const testIdOf = (e: Element) => e.getAttribute('data-testid') ?? e.getAttribute('data-test-id') ?? e.getAttribute('data-qa') ?? ''
const fieldLabel = (e: Element) => nameOf(e, 'textbox')

type Step<B extends LocatorStep['by']> = Extract<LocatorStep, { by: B }>
/** Each step from the elements found so far (the page at first). */
const STEPS: { [B in LocatorStep['by']]: (roots: ParentNode[], s: Step<B>) => Element[] } = {
  role: (roots, s) => all(roots, '*').filter((e) => roleIn(e) === s.role && (s.name === undefined || same(fullName(e, s.role), s.name, s.exact))),
  text: (roots, s) => byText(roots, s.text, s.exact),
  label: (roots, s) => all(roots, 'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [aria-label]').filter((e) => same(fieldLabel(e), s.text, s.exact)),
  placeholder: (roots, s) => all(roots, '[placeholder]').filter((e) => same(e.getAttribute('placeholder') ?? '', s.text)),
  testid: (roots, s) => all(roots, '[data-testid], [data-test-id], [data-qa]').filter((e) => ('re' in s ? new RegExp(s.re).test(testIdOf(e)) : testIdOf(e) === s.id)),
  css: (roots, s) => roots.flatMap((r) => queryCss(r, s.css)),
  nth: (roots, s) => {
    const e = s.n < 0 ? roots[roots.length + s.n] : roots[s.n]
    return e instanceof Element ? [e] : []
  },
  has: (roots, s) => roots.filter((r): r is Element => r instanceof Element && follow([r], s.inner).length > 0),
  hasText: (roots, s) => roots.filter((r): r is Element => r instanceof Element && same(fullText(r), s.text)),
}
/** The steps that narrow what was found (not a search inside it). */
const NARROWING: ReadonlySet<LocatorStep['by']> = new Set(['nth', 'has', 'hasText'])

function follow(roots: ParentNode[], steps: LocatorStep[]): Element[] {
  let found: ParentNode[] = roots
  for (const s of steps) {
    const next = (STEPS[s.by] as (r: ParentNode[], s: LocatorStep) => Element[])(found, s)
    found = NARROWING.has(s.by) ? next : [...new Set(next)]
  }
  return found.filter((e): e is Element => e instanceof Element)
}

/** What a locator finds: the elements, the visible first; a locator that cannot be read — why. */
export function findAll(locator: string, root: ParentNode = document): { els: Element[] } | { error: string } {
  let steps: LocatorStep[]
  try {
    steps = parseLocator(locator)
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
  const els = follow([root], steps)
  return { els: [...els.filter(visible), ...els.filter((e) => !visible(e))] }
}
/** The element an action is for: the first visible one found; none — why (page_look shows what there is). */
export function findOne(locator: string): { el: Element; count: number } | { error: string } {
  const r = findAll(locator)
  if ('error' in r) return r
  const el = r.els[0]
  if (!el) return { error: `Не найдено: ${locator} — посмотри страницу (page_look / page_read) и возьми локатор оттуда` }
  return { el, count: r.els.length }
}
/** An element in words: its role and name (`button «Сохранить»`). */
export function describe(el: Element): string {
  const role = roleIn(el) ?? el.tagName.toLowerCase()
  const name = (nameOf(el, role) || fullText(el)).slice(0, 80)
  return `${role}${name ? ` «${name}»` : ''}`
}
