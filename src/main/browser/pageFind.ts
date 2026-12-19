import type { LocatorStep } from '../../shared/browser/locator'

/**
 * The page's side of an agent's action: the elements a locator's steps lead to (as Playwright would find them, near
 * enough — roles by tag and ARIA, names by label / ARIA / text), then the action on the first one. Written as the
 * page's own script (a string: nothing of the app's bundle goes into a page).
 */
const FIND = String.raw`
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const ROLES = { A: (e) => (e.hasAttribute('href') ? 'link' : ''), BUTTON: () => 'button', SELECT: () => 'combobox', TEXTAREA: () => 'textbox', H1: () => 'heading', H2: () => 'heading', H3: () => 'heading', H4: () => 'heading', H5: () => 'heading', H6: () => 'heading', IMG: () => 'img', LI: () => 'listitem', TR: () => 'row', TD: () => 'cell', TH: () => 'columnheader', DIALOG: () => 'dialog', OPTION: () => 'option', NAV: () => 'navigation', TABLE: () => 'table',
  INPUT: (e) => ({ button: 'button', submit: 'button', reset: 'button', checkbox: 'checkbox', radio: 'radio', range: 'slider', search: 'searchbox' }[(e.type || 'text').toLowerCase()] || 'textbox') }
const roleOf = (e) => e.getAttribute('role') || (ROLES[e.tagName] ? ROLES[e.tagName](e) : '')
const labelText = (e) => { const id = e.id; const l = (id && document.querySelector('label[for="' + CSS.escape(id) + '"]')) || e.closest('label'); return l ? norm(l.innerText) : '' }
const nameOf = (e) => { const by = e.getAttribute('aria-labelledby'); if (by) return norm(by.split(/\s+/).map((i) => document.getElementById(i)?.innerText || '').join(' '))
  return norm(e.getAttribute('aria-label') || labelText(e) || (e.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(e.type) ? e.value : '') || e.getAttribute('alt') || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || '') }
const same = (a, b, exact) => (exact ? norm(a) === norm(b) : norm(a).toLowerCase().includes(norm(b).toLowerCase()))
const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
const all = (roots, sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)])
const byText = (roots, text, exact) => { const hits = all(roots, '*').filter((e) => e.children.length === 0 || [...e.childNodes].some((n) => n.nodeType === 3 && norm(n.textContent))).filter((e) => same(e.innerText || e.textContent, text, exact))
  return hits.filter((e) => !hits.some((o) => o !== e && e.contains(o))) }
const STEP = {
  role: (roots, s) => all(roots, '*').filter((e) => roleOf(e) === s.role && (s.name === undefined || same(nameOf(e), s.name, s.exact))),
  text: (roots, s) => byText(roots, s.text, s.exact),
  label: (roots, s) => all(roots, 'input,textarea,select,[contenteditable],[aria-label]').filter((e) => same(labelText(e) || e.getAttribute('aria-label') || '', s.text, s.exact)),
  placeholder: (roots, s) => all(roots, '[placeholder]').filter((e) => same(e.getAttribute('placeholder'), s.text, false)),
  testid: (roots, s) => all(roots, '[data-testid],[data-test-id],[data-qa]').filter((e) => { const v = e.getAttribute('data-testid') || e.getAttribute('data-test-id') || e.getAttribute('data-qa') || ''; return s.re ? new RegExp(s.re).test(v) : v === s.id }),
  css: (roots, s) => all(roots, s.css),
  nth: (roots, s) => { const e = s.n < 0 ? roots[roots.length + s.n] : roots[s.n]; return e ? [e] : [] },
  has: (roots, s) => roots.filter((r) => run([r], s.inner).length > 0),
  hasText: (roots, s) => roots.filter((r) => same(r.innerText, s.text, false)),
}
const run = (roots, steps) => steps.reduce((acc, s) => (s.by === 'nth' || s.by === 'has' || s.by === 'hasText' ? STEP[s.by](acc, s) : [...new Set(STEP[s.by](acc, s))]), roots)
`

/** What an action does with the element found (the page's side). */
const ACT: Record<'click' | 'focus' | 'describe', string> = {
  click: `e.scrollIntoView({ block: 'center' }); e.click()`,
  focus: `e.scrollIntoView({ block: 'center' }); e.focus(); if (e.select) e.select(); else if (e.isContentEditable) document.execCommand('selectAll')`,
  describe: ``,
}

/** The page's script for an action on what the steps find: the first visible one; its description, or why none. */
export function pageActScript(steps: LocatorStep[], act: keyof typeof ACT): string {
  return `(() => {${FIND}
  const found = run([document], ${JSON.stringify(steps)})
  const e = found.find(visible) || found[0]
  if (!e) return { error: 'Элемент не найден на странице — посмотри её заново (page_look) и возьми локатор оттуда' }
  ${ACT[act]}
  return { ok: (roleOf(e) || e.tagName.toLowerCase()) + ' «' + nameOf(e).slice(0, 80) + '»' + (found.length > 1 ? ' (первый из ' + found.length + ')' : '') }
})()`
}
