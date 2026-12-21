import { Notification } from 'electron'
import type { ApprovalRequest } from '../../shared/agent/approval'
import type { AppContext } from '../app/appContext'

const BODY_MAX = 160
/** An answer sooner than this is no waiting (a chat with auto-approval answers at once): nothing is shown. */
const NOTICE_AFTER_MS = 1000

/**
 * An agent waits for «Разрешить» while the person is elsewhere (the window not in front): the system tells them; a
 * click brings the window up on that chat. With the window in front its card is seen anyway — nothing is shown.
 * The notice goes away with the answer (or the turn stopped): call what is returned.
 */
export function tellApprovalWaits(app: AppContext, r: ApprovalRequest): () => void {
  let n: Notification | undefined
  const timer = setTimeout(() => {
    const w = app.windows.main
    if (!Notification.isSupported() || (w && !w.isDestroyed() && w.isVisible() && w.isFocused())) return
    const body = `${r.agentName}: ${r.summary}`.replace(/\s+/g, ' ')
    n = new Notification({ title: 'ИИ ждёт разрешения', body: body.length > BODY_MAX ? `${body.slice(0, BODY_MAX)}…` : body })
    n.on('click', () => {
      app.windows.showMain()
      app.emitToMain('onChatOpen', r.room)
    })
    n.show()
  }, NOTICE_AFTER_MS)
  return () => {
    clearTimeout(timer)
    n?.close()
  }
}
