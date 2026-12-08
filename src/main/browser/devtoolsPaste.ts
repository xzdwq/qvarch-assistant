import { app, type WebContents } from 'electron'

/**
 * Pasting into the developer tools' console without its warning («Type "allow pasting"…»): the tools' own setting
 * the phrase turns on (`disable-self-xss-warning`, kept with their other settings) — put on each time the tools open,
 * for every page and window of the app. Their modules load a moment after the window: tried until they are there.
 */
const ALLOW_PASTING = `(async () => {
  for (let i = 0; i < 100; i++) {
    try {
      const common = await import('./core/common/common.js')
      common.Settings.Settings.instance().createSetting('disable-self-xss-warning', false, 'Synced').set(true)
      return true
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  return false
})()`

/** The tools of `wc` let paste (when they are open). */
function allowPasting(wc: WebContents): void {
  const tools = wc.devToolsWebContents
  if (!tools || tools.isDestroyed()) return
  void tools.executeJavaScript(ALLOW_PASTING, true).catch(() => undefined)
}

/** Every page's developer tools, once opened, let paste. */
export function allowDevToolsPasting(): void {
  app.on('web-contents-created', (_e, wc) => wc.on('devtools-opened', () => allowPasting(wc)))
}
