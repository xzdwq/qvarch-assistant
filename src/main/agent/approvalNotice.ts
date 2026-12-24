import type { ApprovalRequest } from '../../shared/agent/approval'
import type { AppContext } from '../app/appContext'
import { tellWaits } from '../app/awayNotice'

/**
 * An agent waits for «Разрешить» while the person is elsewhere: the system tells them; a click brings the window up
 * on that chat (a chat with auto-approval answers at once: nothing is shown). The notice goes away with the answer
 * (or the turn stopped): call what is returned.
 */
export function tellApprovalWaits(app: AppContext, r: ApprovalRequest): () => void {
  return tellWaits(app, 'ИИ ждёт разрешения', `${r.agentName}: ${r.summary}`, () => app.emitToMain('onChatOpen', r.room))
}
