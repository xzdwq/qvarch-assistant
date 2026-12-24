import { UI } from '../../shared/browser/uiKits'
import { perLook } from './oneLook'

/** The recorder's reading of the page: an element's text, role, name, label — and how many elements share them. */

/** A JS string literal in single quotes (for the code a locator is). */
export const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`
export const visible = perLook((el: Element) => (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
/** What is never read as words: icons (their ligatures are names of pictures), hidden parts, code. */
export const HIDDEN = `${UI.icon}, svg, [aria-hidden="true"], script, style`
/** What may be a field: a kit's field wrapper or a native control. */
export const FIELDS = `${UI.field}, input, textarea, select`
/** A regular expression's source matching the text literally. */
export const reSrc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/** A text longer than this is nobody's name: not read to its end (a whole table). */
const LONG_TEXT = 1000
/** An element's text made of its children's, icons and fields' values left out; undefined — too long. */
const readText = perLook((el: Element): string | undefined => {
  if (el.matches(HIDDEN) || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return ''
  let out = ''
  for (const n of el.childNodes) {
    const t = n.nodeType === Node.TEXT_NODE ? (n.textContent ?? '') : n.nodeType === Node.ELEMENT_NODE ? readText(n as Element) : ''
    if (t === undefined) return undefined
    if (!t) continue
    out = (out + t).replace(/\s+/g, ' ')
    if (out.length > LONG_TEXT) return undefined
  }
  return /^(DIV|P|LI|TR|BR|H\d)$/.test(el.tagName) ? `${out} ` : out
})
/** An element's own visible text, icons left out, one line (longer than `max`, at most LONG_TEXT, — none). */
export function textOf(el: Element, max = 80): string {
  const t = readText(el)?.replace(/\s+/g, ' ').trim() ?? ''
  return t.length > max ? '' : t
}
/** The page's elements by their text (as textOf reads it), in the page's order. */
const elementsByText = perLook((max: number): Map<string, Element[]> => {
  const by = new Map<string, Element[]>()
  for (const e of document.querySelectorAll('*')) {
    const t = textOf(e, max)
    if (!t) continue
    const same = by.get(t)
    if (same) same.push(e)
    else by.set(t, [e])
  }
  return by
})
export const withText = (text: string, max = 80): Element[] => elementsByText(max).get(text) ?? []
/** The text of an element's own text nodes (not of its children). */
export function ownText(el: Element): string {
  return [...el.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}
const ROLE_OF_TAG: Record<string, string> = { BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox' }
/** Where the elements of a role can be (not every element of the page is looked at). */
const ROLE_SEL: Record<string, string> = {
  button: 'button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"], input[type="image"]',
  link: 'a[href], [role="link"]',
  textbox: 'input, textarea, [role="textbox"]',
  checkbox: 'input[type="checkbox"], [role="checkbox"]',
  radio: 'input[type="radio"], [role="radio"]',
  combobox: 'select, [role="combobox"]',
}
export function roleOf(el: Element): string | undefined {
  const r = el.getAttribute('role')
  if (r && !/^(presentation|none|generic|listitem|list)$/.test(r)) return r
  if (el instanceof HTMLAnchorElement && el.hasAttribute('href')) return 'link'
  if (el instanceof HTMLInputElement) return Object.hasOwn(ROLE_OF_INPUT, el.type) ? ROLE_OF_INPUT[el.type] : undefined
  return ROLE_OF_TAG[el.tagName]
}
/** Input types text is typed into. */
export const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(['text', 'email', 'search', 'tel', 'url', 'number', 'password', ''])
/** Input types that are a flag (checked / not). */
export const CHECKABLE_INPUT_TYPES: ReadonlySet<string> = new Set(['checkbox', 'radio'])
/** An input's type → its role (the other types have none to be found by). */
const ROLE_OF_INPUT: Record<string, string> = {
  button: 'button', submit: 'button', reset: 'button', image: 'button',
  checkbox: 'checkbox',
  radio: 'radio',
  ...Object.fromEntries([...TEXT_INPUT_TYPES].map((t) => [t, 'textbox'])),
}
/** Roles named by their label (a field, a flag), not by their text. */
const LABELLED_ROLES: ReadonlySet<string> = new Set(['textbox', 'combobox', 'checkbox', 'radio'])
/** An editor's own element: text is typed straight into it (contenteditable), not into a field — the outermost one. */
export const isEditor = (el: Element): boolean => (el as HTMLElement).isContentEditable && !(el.parentElement as HTMLElement | null)?.isContentEditable
/** Editors as CSS (the page's own mark, whatever its value). */
export const EDITORS = '[contenteditable]:not([contenteditable="false"])'
/** The label of a field: <label for>, a wrapping <label> (a kit's field wrapper may be one), aria. */
export function labelOf(el: Element): string {
  const a = el.getAttribute('aria-label')
  if (a) return a.trim()
  // (inside a web component its labels are in its own tree)
  const own = el.getRootNode()
  const root = own instanceof ShadowRoot ? own : document
  const by = el.getAttribute('aria-labelledby')
  if (by) {
    const t = by.split(/\s+/).map((id) => root.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim()
    if (t) return t
  }
  if (el.id) {
    const l = root.querySelector(`label[for="${CSS.escape(el.id)}"]`)
    if (l) return textOf(l)
  }
  const wrap = el.closest('label')
  if (wrap) {
    const ql = wrap.querySelector(UI.fieldLabel)
    // a kit's field without a label of its own: what it shows is its value, not a label
    return ql ? textOf(ql) : wrap.matches(UI.field) ? '' : textOf(wrap)
  }
  return ''
}
export function nameOf(el: Element, role: string): string {
  if (LABELLED_ROLES.has(role)) return labelOf(el)
  const a = el.getAttribute('aria-label')
  if (a) return a.trim()
  if (el instanceof HTMLInputElement) return (el.value || el.title || el.alt || '').trim()
  return textOf(el) || (el.getAttribute('title') ?? '').trim()
}
/** How many visible elements a role / name pair matches the way Playwright does (a part of the name, any case). */
export function countRole(role: string, name: string, exact: boolean): number {
  const n = name.toLowerCase()
  return namesOf(role).filter((m) => (exact ? m === n : m.includes(n))).length
}
/** The names (in lower case) of a role's visible elements. */
const namesOf = perLook((role: string): string[] =>
  [...document.querySelectorAll(ROLE_SEL[role] ?? `[role="${role}"]`)].filter((e) => roleOf(e) === role && visible(e)).map((e) => nameOf(e, role).toLowerCase()),
)
/** An XPath string literal (quotes of both kinds → concat()). */
export const xq = (t: string) => (!t.includes('"') ? `"${t}"` : !t.includes("'") ? `'${t}'` : `concat("${t.split('"').join('", \'"\', "')}")`)
/** How many visible elements have exactly this text (the innermost ones). */
export function countText(text: string, root: Node = document): number {
  // (the words in the DOM itself too: two blocks' words read apart are one word to Playwright)
  const inDom = (e: Element) => (e.textContent ?? '').replace(/[ \t\r\n]+/g, ' ').includes(text)
  return withText(text).filter((e) => e !== root && root.contains(e) && visible(e) && inDom(e) && ![...e.children].some((k) => textOf(k) === text)).length
}
/** The page's elements with a field inside. */
export const holdingField = perLook((): Set<Element> => {
  const out = new Set<Element>()
  for (const f of document.querySelectorAll(FIELDS)) for (let p = f.parentElement; p && !out.has(p); p = p.parentElement) out.add(p)
  return out
})
/** How many fields a block holds: a kit's field is one, with the input inside it (not two). */
export const fieldsIn = (root: Element) => [...root.querySelectorAll(FIELDS)].filter((x) => x.matches(UI.field) || !x.parentElement?.closest(UI.field)).length
/** An element holding exactly this text (as Playwright's getByText exact: the whole text, any spaces). */
export const hasExact = (root: Element, text: string) => withText(text, 200).some((e) => root.contains(e))
