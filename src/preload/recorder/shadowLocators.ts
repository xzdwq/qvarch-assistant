import { cssLocator, cssOf } from './cssPath'
import { EDITORS, isEditor, labelOf, nameOf, q, roleOf, textOf, visible } from './domText'
import { anchoredLocator, testIdHolder, testIdLocator, testIdOf } from './testIdLocators'

/**
 * Locators inside a web component: its elements live in a tree of their own (an open shadow root), which the page's
 * queries do not see — and Playwright's do. The component is found on the page, the element — within it.
 */

/** The component an element is inside of (its shadow root's host); an element of the page itself — none. */
export function shadowHost(el: Element): Element | undefined {
  const root = el.getRootNode()
  return root instanceof ShadowRoot ? root.host : undefined
}
/** Every element within a component, as Playwright looks through it: its own tree, what is put into it, the components inside. */
function elementsIn(host: Element): Element[] {
  const out: Element[] = []
  const walk = (root: ParentNode) => {
    for (const e of root.querySelectorAll('*')) {
      out.push(e)
      if (e.shadowRoot) walk(e.shadowRoot)
    }
  }
  if (host.shadowRoot) walk(host.shadowRoot)
  walk(host)
  return out
}
/** The component itself: its test id, its path when that alone tells it, else the record it is in. */
function hostLocator(host: Element): string {
  if (shadowHost(host)) return shadowLocator(host) ?? cssLocator(host)
  const tid = testIdLocator(host)
  if (tid?.holder === host) return tid.loc
  const css = cssLocator(host)
  return /\.nth\(\d+\)$/.test(css) ? (anchoredLocator(host) ?? css) : css
}
/** The locator of an element inside a component; an element of the page itself — none. */
export function shadowLocator(el: Element): string | undefined {
  const host = shadowHost(el)
  if (!host) return undefined
  const at = hostLocator(host)
  const all = elementsIn(host)
  const only = (is: (e: Element) => boolean) => all.filter((e) => visible(e) && is(e)).length === 1
  const tid = testIdHolder(el)
  if (tid?.holder === el && !testIdOf(tid.value).numbered && only((e) => e.getAttribute(tid.attr) === tid.value)) return tid.attr === 'data-testid' ? `${at}.getByTestId(${q(tid.value)})` : `${at}.locator(${q(`[${tid.attr}="${CSS.escape(tid.value)}"]`)})`
  const role = roleOf(el)
  const name = role ? nameOf(el, role) : ''
  if (role && name && only((e) => roleOf(e) === role && nameOf(e, role) === name)) return `${at}.getByRole(${q(role)}, { name: ${q(name)}, exact: true })`
  const ph = el.getAttribute('placeholder')?.trim()
  if (ph && only((e) => e.getAttribute('placeholder')?.trim() === ph)) return `${at}.getByPlaceholder(${q(ph)}, { exact: true })`
  const label = labelOf(el)
  if (label && only((e) => e.matches(`input, textarea, select, ${EDITORS}`) && labelOf(e) === label)) return `${at}.getByLabel(${q(label)}, { exact: true })`
  // (an editor's text is what is typed into it, not what it is found by)
  const text = isEditor(el) ? '' : textOf(el, 60)
  if (text && only((e) => textOf(e, 60) === text && ![...e.children].some((k) => textOf(k, 60) === text))) return `${at}.getByText(${q(text)}, { exact: true })`
  const css = isEditor(el) ? EDITORS : cssOf(el, el.getRootNode() as ShadowRoot)
  const same = all.filter((e) => e.matches(css))
  return `${at}.locator(${q(css)})${same.length > 1 ? `.nth(${same.indexOf(el)})` : ''}`
}
