import type { WebContents } from 'electron'
import type { DictationMessage } from '../../shared/voice/dictation'
import { dictationLanguage, formatDictated } from '../../shared/voice/dictationRules'
import { dictationHotkeyOr, matchesHotkey } from '../../shared/voice/hotkey'
import { contentsOf, type AppContext } from '../app/appContext'
import { pressOf, type WindowKeys } from '../app/windowKeys'
import { Dictation } from '../voice/dictation'
import { fieldOf } from '../voice/dictationField'
import { handle, listen } from './router'

/**
 * Dictation into any field of the main window: its key is heard in every page of it (the window's own, the browser's,
 * the notes' browser component) before the page sees it (WindowKeys). The island is left out: the listening is shown in
 * the main window's header.
 */
export function registerDictationIpc(app: AppContext, keys: WindowKeys): void {
  const dictation = new Dictation({
    problem: () => app.voice.problem(),
    language: (area) => dictationLanguage(area, app.store.cfg.voice.languages, app.voice.language),
    listen: (language, events) => app.voice.listen(language, events),
    format: (text, area) => formatDictated(text, app.store.cfg.voice.rules, area),
    changed: (s) => app.emitToMain('onDictation', s),
  })
  const fieldIn = (wc: WebContents) => fieldOf(wc, wc === contentsOf(app.windows.main))
  keys.add((page, key) => {
    if (dictation.active && key.code === 'Escape') return () => dictation.cancel()
    return matchesHotkey(dictationHotkeyOr(app.store.cfg.voice.hotkey), pressOf(key)) ? () => dictation.toggle(() => fieldIn(page)) : undefined
  })
  /** The page that had the focus when the pointer came to the header's microphone. */
  let aimed: WebContents | undefined
  /** The header's microphone pressed: as the key pressed in the page with the caret, which gets its focus back. */
  function press(): void {
    const main = contentsOf(app.windows.main)
    const page = aimed && !aimed.isDestroyed() ? aimed : main
    if (!page) return
    if (page !== main) page.focus()
    dictation.toggle(() => fieldIn(page))
  }

  /** Each message of the window's. */
  const tell: { [K in DictationMessage['type']]: (m: Extract<DictationMessage, { type: K }>) => void } = {
    aim: () => (aimed = keys.page()),
    press,
    sound: (m) => dictation.sound(m.pcm),
    soundEnd: () => void dictation.soundEnd(),
    stop: () => dictation.stop(),
    cancel: () => dictation.cancel(),
    failed: (m) => dictation.fail(m.message),
  }
  handle('dictationState', () => dictation.state)
  listen('dictationTell', (_e, m) => (tell[m.type] as (m: DictationMessage) => void)(m))
}
