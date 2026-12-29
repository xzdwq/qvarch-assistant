import { app as electronApp, webContents, type WebContents } from 'electron'
import type { DictationMessage } from '../../shared/voice/dictation'
import { dictationLanguage, formatDictated } from '../../shared/voice/dictationRules'
import { dictationHotkeyOr, matchesHotkey } from '../../shared/voice/hotkey'
import { contentsOf, type AppContext } from '../app/appContext'
import { Dictation } from '../voice/dictation'
import { fieldOf } from '../voice/dictationField'
import { releaseHeld } from '../voice/heldKeys'
import { handle, listen } from './router'

/**
 * Dictation into any field of the main window: its key is heard in every page of it (the window's own, the browser's,
 * the notes' browser component) before the page sees it. The island is left out: the listening is shown in the main
 * window's header.
 */
export function registerDictationIpc(app: AppContext): void {
  const dictation = new Dictation({
    problem: () => app.voice.problem(),
    language: (area) => dictationLanguage(area, app.store.cfg.voice.languages, app.voice.language),
    listen: (language, events) => app.voice.listen(language, events),
    format: (text, area) => formatDictated(text, app.store.cfg.voice.rules, area),
    changed: (s) => app.emitToMain('onDictation', s),
  })
  const fieldIn = (wc: WebContents) => fieldOf(wc, wc === contentsOf(app.windows.main))
  /** The settings are taking a new combination: the present one does nothing meanwhile. */
  let capturing = false

  /** What a key does now; undefined — it is the page's own. */
  const keyAction = (wc: WebContents, key: Electron.Input): (() => void) | undefined => {
    if (capturing || wc === contentsOf(app.windows.island?.win)) return undefined
    if (dictation.active && key.code === 'Escape') return () => dictation.cancel()
    const pressed = { code: key.code, ctrl: key.control, alt: key.alt, shift: key.shift, meta: key.meta }
    return matchesHotkey(dictationHotkeyOr(app.store.cfg.voice.hotkey), pressed) ? () => dictation.toggle(() => fieldIn(wc)) : undefined
  }
  /** The page that had the focus last, and the one that had it when the pointer came to the header's microphone. */
  let focused: WebContents | undefined
  let aimed: WebContents | undefined
  /** The header's microphone pressed: as the key pressed in the page with the caret, which gets its focus back. */
  function press(): void {
    const main = contentsOf(app.windows.main)
    const page = aimed && !aimed.isDestroyed() ? aimed : main
    if (!page) return
    if (page !== main) page.focus()
    dictation.toggle(() => fieldIn(page))
  }
  electronApp.on('web-contents-created', (_e, wc) => {
    wc.on('focus', () => void (wc !== contentsOf(app.windows.island?.win) && (focused = wc)))
    wc.on('before-input-event', (e, key) => {
      if (key.type !== 'keyDown') return
      const act = keyAction(wc, key)
      if (!act) return
      e.preventDefault()
      releaseHeld(wc, key)
      if (!key.isAutoRepeat) act()
    })
  })

  /** Each message of the window's. */
  const tell: { [K in DictationMessage['type']]: (m: Extract<DictationMessage, { type: K }>) => void } = {
    aim: () => (aimed = webContents.getFocusedWebContents() ?? focused),
    press,
    sound: (m) => dictation.sound(m.pcm),
    soundEnd: () => void dictation.soundEnd(),
    stop: () => dictation.stop(),
    cancel: () => dictation.cancel(),
    failed: (m) => dictation.fail(m.message),
    keyCapture: (m) => (capturing = m.on),
  }
  handle('dictationState', () => dictation.state)
  listen('dictationTell', (_e, m) => (tell[m.type] as (m: DictationMessage) => void)(m))
}
