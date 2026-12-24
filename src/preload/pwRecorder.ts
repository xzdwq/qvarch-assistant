/// <reference lib="dom" />
import { ipcRenderer, webUtils } from 'electron'
import { PAGE_MARK } from '../shared/browser/pageMarks'
import { PAGE_CHANNELS, type PageRecState } from '../shared/browser/pageChannels'
import { UI } from '../shared/browser/uiKits'
import { CHECKABLE_INPUT_TYPES, TEXT_INPUT_TYPES, q, textOf, fieldLocator, rowFieldLocator, listFieldLocator, locatorFor, placeOf, fileInputLocator, whatOf, qt, sayClick, fieldWords, say, targetOf, innerOf, isEditor, shadowHost } from './recorderDom'

/**
 * Recording a Playwright scenario in the app's browser: clicks, typing, Enter / Escape, choices in lists — each
 * as a line of Playwright code with a locator a person would write (test id → role and name → placeholder /
 * label → text, narrowed to a menu / a dialog when not unique → CSS). Icon ligatures (aria-hidden) are not
 * names. Passwords are never written down. The lines go to the app; it puts them into the note's block.
 */
/** A line; `replace` — the same click just written (twice: a double click) goes, this one stands for it. */
type Act = {
  code: string
  note?: string
  replace?: string
  /** Files picked into a file field / dropped onto an element: kept with the notebook, the line made from them there. */
  files?: { how: 'input' | 'drop'; loc: string; paths: string[]; where: string; opener?: boolean }
}
let on = false

// typing: one fill() per field, written when the next thing happens
type Typed = HTMLInputElement | HTMLTextAreaElement | HTMLElement
let typing: { el: Typed; loc: string } | undefined
const isField = (el: Element): el is HTMLInputElement | HTMLTextAreaElement => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
/** What is typed: a field's value, an editor's text (its last line's own break is not typed). */
const typedIn = (el: Typed): string => (isField(el) ? el.value : el.innerText.replace(/\n$/, ''))
function flush(): void {
  const t = typing
  typing = undefined
  if (!t) return
  const where = fieldWords(t.el)
  const into = `в ${where}`
  if (t.el instanceof HTMLInputElement && t.el.type === 'password') send({ code: say(`await ${t.loc}.fill('')`, `Ввести пароль ${into} (пароль не записывается — подставьте сами)`), note: 'пароль' })
  else {
    const text = typedIn(t.el)
    send({ code: say(`await ${t.loc}.fill(${q(text)})`, text ? `Ввести ${qt(text.length > 80 ? `${text.slice(0, 80)}…` : text)} ${into}` : `Очистить ${where}`) })
  }
}
function send(a: Act): void {
  ipcRenderer.send(PAGE_CHANNELS.recAct, a)
  flashBadge()
}

let lastField: string | undefined
/** A field that opens a list of options when clicked (a select, a combobox — a kit's select with its search box). */
const opensList = (el: Element) => /^(listbox|true|menu)$/.test(el.getAttribute('aria-haspopup') ?? '') || !!el.closest(UI.listField)
function onClick(e: MouseEvent): void {
  if (!on || !e.isTrusted || (e.target as Element)?.closest?.('#qa-pwrec')) return
  const el = targetOf(e)
  // the page itself (an empty spot): nothing to repeat
  if (el === document.documentElement || el === document.body) return
  if (el instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(el.type)) {
    // a typing field: its click is nothing to repeat (the typing is) — unless it opens a list (a select with a search
    // box): without that click a replay finds the list shut and its option nowhere
    if (!opensList(el)) return
    if (typing && typing.el !== el) flush()
    // the field by its label (its kit's wrapper), else the input itself — the check of the pick follows what this points at
    const { loc: fld, onField } = listFieldLocator(el)
    send({ code: say(`await ${fld}.click()`, `Открыть список ${fieldWords(el).replace(/^поле /, "")}`) })
    lastField = fld
    lastFieldEl = onField ? (el.closest(UI.field) ?? el) : el
    return
  }
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return
  // (another place in the editor being typed into: the text goes as a whole)
  if (typing?.el === el) return
  flush()
  const loc = locatorFor(el)
  const words = sayClick(el)
  if (el instanceof HTMLInputElement && CHECKABLE_INPUT_TYPES.has(el.type)) send({ code: say(`await ${loc}.${el.checked ? 'check' : 'uncheck'}()`, words) })
  else send({ code: say(`await ${loc}.click()`, words) })
  // a field opened: remembered; one of its options picked — the field must show it before the next step
  const field = el.closest(UI.field)
  if (field) ((lastField = fieldLocator(el) ?? rowFieldLocator(el)), (lastFieldEl = field))
  else if (lastField && el.closest(UI.menu) && el.matches(UI.option)) expectPicked(lastField, lastFieldEl, textOf(el, 60))
}
let lastFieldEl: Element | undefined
/**
 * An option picked: the field must show it before the next step — checked the way the field shows it, looked at a
 * moment after the pick: its text (a select's chip, its shown value) or its input's value (a select with a search box
 * filled by the pick). Shown neither way — no check (a wrong one would fail a right replay).
 */
function expectPicked(loc: string, fieldEl: Element | undefined, opt: string): void {
  lastField = undefined
  lastFieldEl = undefined
  if (!opt || !fieldEl) return
  pickDue = new Promise<void>((due) =>
    setTimeout(() => {
      const input = (fieldEl.matches('input') ? fieldEl : fieldEl.querySelector('input')) as HTMLInputElement | null
      const shown = (fieldEl as HTMLElement).innerText ?? ''
      if (shown.includes(opt)) send({ code: say(`await expect(${loc}).toContainText(${q(opt)})`, '-') })
      // (the value in the field's input: the input itself checked — the field's locator may already be the input)
      else if (input && input.value.trim() === opt) send({ code: say(`await expect(${input === fieldEl ? loc : `${loc}.locator('input').first()`}).toHaveValue(${q(opt)})`, '-') })
      due()
    }, PICK_SHOWN_MS),
  )
}
/** A pick's check still due: «Стоп» waits for it before saying the page has written everything. */
let pickDue: Promise<void> = Promise.resolve()
/** A field shows the option picked after its list closes and it re-renders: looked at once, this long after. */
const PICK_SHOWN_MS = 250
function onDbl(e: MouseEvent): void {
  if (!on || !e.isTrusted || (e.target as Element)?.closest?.('#qa-pwrec')) return
  const el = targetOf(e)
  if (el === document.documentElement || el === document.body) return
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return
  const loc = locatorFor(el)
  send({ code: say(`await ${loc}.dblclick()`, sayClick(el, true)), replace: `await ${loc}.click()` })
}
function onInput(e: Event): void {
  if (!on || !e.isTrusted) return
  const el = innerOf(e)
  // inside a web component `change` does not come out to the page: a choice is taken from its `input`
  if (shadowHost(el) && picked(el)) return
  if (!isField(el) && !(el instanceof HTMLElement && isEditor(el))) return
  if (el instanceof HTMLInputElement && /^(checkbox|radio|file|range|color)$/.test(el.type)) return
  if (typing?.el !== el) {
    flush()
    typing = { el, loc: locatorFor(el) }
  }
}
/**
 * A file field opened (a click on it — the person's, or the page's own input.click() from its «Загрузить» button):
 * the files chosen next replace the click that opened the system's window (a replay never shows that window).
 */
let fileOpenAt = 0
document.addEventListener('click', (e) => innerOf(e)?.matches?.('input[type="file"]') && (fileOpenAt = Date.now()), true)
const pathsOf = (list: FileList | null | undefined) => [...(list ?? [])].map((f) => webUtils.getPathForFile(f)).filter(Boolean)
function onDrop(e: DragEvent): void {
  if (!on || !e.isTrusted || !e.dataTransfer?.files.length) return
  const paths = pathsOf(e.dataTransfer.files)
  const el = targetOf(e)
  if (!paths.length || !el || el === document.documentElement) return
  flush()
  send({ code: '', files: { how: 'drop', loc: locatorFor(el), paths, where: whatOf(el).text || 'область загрузки' } })
}
function onChange(e: Event): void {
  if (!on || !e.isTrusted) return
  const el = innerOf(e)
  if (!picked(el) && typing?.el === el) flush()
}
/** Files chosen, an option of a native list picked: written; anything else is not a choice (false). */
function picked(el: Element): boolean {
  if (el instanceof HTMLInputElement && el.type === 'file') {
    const paths = pathsOf(el.files)
    if (!paths.length) return true
    flush()
    send({ code: '', files: { how: 'input', loc: shadowHost(el) ? locatorFor(el) : fileInputLocator(el), paths, where: placeOf(el).trim().replace(/^в /, ''), opener: Date.now() - fileOpenAt < 300_000 } })
    fileOpenAt = 0
    return true
  }
  if (el instanceof HTMLSelectElement) {
    flush()
    const opt = el.selectedOptions[0]?.textContent?.trim() || el.value
    send({ code: say(`await ${locatorFor(el)}.selectOption(${q(el.value)})`, `Выбрать ${qt(opt)} в списке ${qt(whatOf(el).text || 'без подписи')}`) })
    return true
  }
  return false
}
function onKey(e: KeyboardEvent): void {
  if (!on || !e.isTrusted || !['Enter', 'Escape', 'Tab'].includes(e.key)) return
  const el = innerOf(e)
  const loc = typing?.el === el ? typing.loc : el && el !== document.body ? locatorFor(el) : undefined
  flush()
  if (e.key === 'Tab') return
  const key = e.key === 'Escape' ? 'Esc' : e.key
  send({ code: say(loc ? `await ${loc}.press(${q(e.key)})` : `await page.keyboard.press(${q(e.key)})`, el && el !== document.body && (isField(el) || isEditor(el)) ?`Нажать ${key} в ${fieldWords(el)}` : `Нажать ${key}`) })
}

// ---------- what the page shows while recording: the element under the pointer, a badge ----------
let box: HTMLDivElement | undefined
let badge: HTMLDivElement | undefined
let count = 0
function ui(show: boolean): void {
  box?.remove()
  badge?.remove()
  box = badge = undefined
  if (!show) return
  box = document.createElement('div')
  box.id = 'qa-pwrec'
  box.style.cssText = `position:fixed;z-index:2147483646;pointer-events:none;border:2px solid ${PAGE_MARK.line};border-radius:3px;background:${PAGE_MARK.faintFill};display:none`
  badge = document.createElement('div')
  badge.id = 'qa-pwrec'
  badge.style.cssText = `position:fixed;z-index:2147483647;right:10px;bottom:10px;padding:5px 10px;border-radius:14px;background:${PAGE_MARK.line};color:${PAGE_MARK.onLine};font:600 12px system-ui,sans-serif;box-shadow:0 2px 8px ${PAGE_MARK.shadow};pointer-events:none`
  sayBadge()
  document.documentElement.append(box, badge)
}
/** The pointer is over an embedded page (an iframe): what is done in there does not reach the recorder. */
let overFrame = false
function sayBadge(): void {
  if (badge) badge.textContent = `● Запись${count ? ` · ${count}` : ''}${overFrame ? ' · действия внутри встроенной страницы (iframe) не записываются' : ''}`
}
function flashBadge(): void {
  count++
  sayBadge()
}
function onOver(e: MouseEvent): void {
  if (!on || !box) return
  const el = targetOf(e)
  const r = el.getBoundingClientRect()
  Object.assign(box.style, { display: 'block', left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` })
  box.title = ''
  const frame = innerOf(e) instanceof HTMLIFrameElement
  if (frame !== overFrame) ((overFrame = frame), sayBadge())
}
function set(v: boolean): void {
  if (v === on) return
  if (!v) flush()
  on = v
  if (document.documentElement) ui(v)
}
document.addEventListener('click', onClick, true)
document.addEventListener('dblclick', onDbl, true)
document.addEventListener('input', onInput, true)
document.addEventListener('change', onChange, true)
document.addEventListener('drop', onDrop, true)
document.addEventListener('keydown', onKey, true)
document.addEventListener('mouseover', onOver, true)
window.addEventListener('blur', flush)
window.addEventListener('beforeunload', flush)
ipcRenderer.on(PAGE_CHANNELS.rec, (_e, v: boolean) => set(!!v))
// «Стоп» pressed: the typing not written yet goes now, a pick's check due — then the app is told (its lines came first)
ipcRenderer.on(PAGE_CHANNELS.recFlush, (_e, ackId: string) => {
  flush()
  void pickDue.then(() => ipcRenderer.send(PAGE_CHANNELS.recFlushed, ackId))
})
window.addEventListener('DOMContentLoaded', () => {
  void ipcRenderer.invoke(PAGE_CHANNELS.recGet).then((v: PageRecState | null) => {
    if (!v?.on) return
    // a new page while recording: the badge goes on with the count so far
    set(true)
    count = v.count
    sayBadge()
  })
})
