import type { WebContents, WebFrameMain } from 'electron'
import { DICTATION_TAKER } from '../../shared/voice/dictation'
import { DICTATION_AREA_ATTR, dictationAreaOr, type DictationArea } from '../../shared/voice/dictationRules'

/** Where the field dictated into is now: under the caret, focus elsewhere, no more on the page. */
export type FieldPlace = 'here' | 'away' | 'gone'
/** The text field a dictation started in. */
export interface DictationField {
  /** what kind of place it is in (the text is made by that place's rules) */
  area: DictationArea
  /** its place, and the character right before the caret ('' — the field's start) */
  look(): Promise<{ place: FieldPlace; before: string }>
  focus(): Promise<void>
  /** typed at the caret, as if by keyboard (undone, seen by the page as typing); fails when it was not taken */
  insert(text: string): Promise<void>
}

/** The field remembered on its page between the calls. */
const KEPT = `window[Symbol.for('qvarch.dictation')]`
/** What takes the text for the field itself (DictationTaker); undefined — it is typed into. */
const TAKER = `[Symbol.for(${JSON.stringify(DICTATION_TAKER)})]`
/** The element with the caret, through shadow roots; undefined — not a field to dictate into (a password never is). */
const MARK = `(() => {
  let e = document.activeElement
  while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement
  const typed = e?.tagName === 'TEXTAREA' || (e?.tagName === 'INPUT' && ['text', 'search', 'url', 'tel', 'email', 'number'].includes(e.type))
  const field = !!e && (e.isContentEditable || (typed && !e.readOnly && !e.disabled)) && (e${TAKER}?.takes() ?? true)
  ${KEPT} = field ? e : undefined
  return field
})()`
const LOOK = `(() => {
  const field = ${KEPT}
  const taker = field?.${TAKER}
  if (!field?.isConnected || taker?.takes() === false) return { place: 'gone', before: '' }
  let e = document.activeElement
  while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement
  if (e !== field) return { place: 'away', before: '' }
  if (taker) return { place: 'here', before: taker.before() }
  if (!field.isContentEditable) return { place: 'here', before: field.value.slice(0, field.selectionStart ?? undefined).slice(-1) }
  const s = getSelection()
  if (!s?.rangeCount) return { place: 'here', before: '' }
  const r = s.getRangeAt(0)
  const text = r.startContainer.nodeType === Node.TEXT_NODE ? r.startContainer.data.slice(0, r.startOffset) : (r.startContainer.childNodes[r.startOffset - 1]?.textContent ?? '')
  return { place: 'here', before: text.slice(-1) }
})()`
/** The area named by the nearest element around the field, through shadow roots. */
const AREA = `(() => {
  for (let e = ${KEPT}; e; e = e.getRootNode().host) {
    const named = e.closest('[${DICTATION_AREA_ATTR}]')
    if (named) return named.getAttribute('${DICTATION_AREA_ATTR}')
  }
})()`
const FOCUS = `(window.focus(), ${KEPT}?.focus({ preventScroll: true }), undefined)`
/** The text given to the field's taker: 'taken'; 'typed' — it has none, the text is to be typed. */
const give = (text: string) => `(() => {
  const taker = ${KEPT}?.${TAKER}
  if (!taker) return 'typed'
  taker.insert(${JSON.stringify(text)})
  return 'taken'
})()`

/**
 * The field with the caret in a page (the app's window — `own`: its elements name their areas; a browser's page or its
 * frame); undefined — there is none.
 */
export async function fieldOf(wc: WebContents, own: boolean): Promise<DictationField | undefined> {
  const frame: WebFrameMain = wc.focusedFrame ?? wc.mainFrame
  const run = async <T>(script: string): Promise<T | undefined> => {
    if (wc.isDestroyed() || frame.isDestroyed()) return undefined
    // (the page left meanwhile: its scripts are gone)
    return (await frame.executeJavaScript(script).catch(() => undefined)) as T | undefined
  }
  if (!(await run<boolean>(MARK))) return undefined
  return {
    area: own ? dictationAreaOr(await run(AREA)) : 'page',
    async look() {
      const seen = (await run<{ place: FieldPlace; before: string }>(LOOK)) ?? { place: 'gone' as const, before: '' }
      // (typing goes to the page's focused frame: another one — not to this field)
      const elsewhere = seen.place === 'here' && !!wc.focusedFrame && wc.focusedFrame !== frame
      return elsewhere ? { place: 'away', before: '' } : seen
    },
    focus: async () => void (await run(FOCUS)),
    async insert(text) {
      const way = await run<'taken' | 'typed'>(give(text))
      if (!way) throw new Error('The page did not take the text')
      if (way === 'typed') await wc.insertText(text)
    },
  }
}
