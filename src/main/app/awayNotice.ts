import { Notification } from 'electron'
import type { AppContext } from './appContext'

const BODY_MAX = 160
/** An answer sooner than this is no waiting: nothing is shown. */
const NOTICE_AFTER_MS = 1000

/** A notice's text on one line, cut. */
export const noticeText = (s: string): string => {
  const line = s.replace(/\s+/g, ' ')
  return line.length > BODY_MAX ? `${line.slice(0, BODY_MAX)}…` : line
}

/**
 * Something waits for the person while they are elsewhere (the main window not in front): the system tells them; a
 * click brings the window up (and does `clicked`). With the window in front it is seen anyway — nothing is shown.
 * Answered — call what is returned: the notice goes away.
 */
export function tellWaits(app: AppContext, title: string, body: string, clicked?: () => void): () => void {
  let n: Notification | undefined
  const timer = setTimeout(() => {
    const w = app.windows.main
    if (!Notification.isSupported() || (w && !w.isDestroyed() && w.isVisible() && w.isFocused())) return
    n = new Notification({ title, body: noticeText(body) })
    n.on('click', () => {
      app.windows.showMain()
      clicked?.()
    })
    n.show()
  }, NOTICE_AFTER_MS)
  return () => {
    clearTimeout(timer)
    n?.close()
  }
}
