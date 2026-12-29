import type { Input, WebContents } from 'electron'

/** The modifiers of a combination: how the pressed key tells them, how a page hears them. */
const MODIFIERS = [
  { held: 'control', key: 'Control', code: 'ControlLeft', keyCode: 17 },
  { held: 'alt', key: 'Alt', code: 'AltLeft', keyCode: 18 },
  { held: 'shift', key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
  { held: 'meta', key: 'Meta', code: 'MetaLeft', keyCode: 91 },
] as const satisfies ReadonlyArray<{ held: keyof Input; key: string; code: string; keyCode: number }>

/** The script that tells the element with the focus that a combination's modifiers are released; '' — it has none. */
export function releaseScript(key: Pick<Input, (typeof MODIFIERS)[number]['held']>): string {
  const held = MODIFIERS.filter((m) => key[m.held]).map(({ key, code, keyCode }) => ({ key, code, keyCode, bubbles: true, composed: true }))
  if (!held.length) return ''
  return `(() => {
  let e = document.activeElement ?? document
  while (e.shadowRoot?.activeElement) e = e.shadowRoot.activeElement
  for (const k of ${JSON.stringify(held)}) e.dispatchEvent(new KeyboardEvent('keyup', k))
})()`
}

/**
 * A combination taken from a page: Chromium then keeps from it every key release until the next press, so the page
 * would take Ctrl for held (a terminal drops the text inserted meanwhile). It is told they are released.
 */
export function releaseHeld(wc: WebContents, key: Input): void {
  const script = releaseScript(key)
  if (script) void (wc.focusedFrame ?? wc.mainFrame).executeJavaScript(script).catch(() => undefined)
}
