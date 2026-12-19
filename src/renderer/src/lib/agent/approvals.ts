import { computed, shallowRef } from 'vue'
import { AUTO_APPROVE_OFF_KEY, autoApproves, isApprovalAnswer, withAutoApprove, type ApprovalAnswer, type ApprovalRequest } from '@shared/agent/approval'
import { storedRef } from '../storedRef'

/** The agents' risky steps waiting for the person's answer (a card in their chat each), by id. */
export const pendingApprovals = shallowRef<ReadonlyMap<string, ApprovalRequest>>(new Map())
const waiting = new Map<string, (a: ApprovalAnswer) => void>()

/** The chats where the person turned auto-approval off (on in every other one). */
const autoOff = storedRef<string[]>(AUTO_APPROVE_OFF_KEY, [])
/** Whether a chat's risky steps go unasked. */
export const autoApproveIn = (room: string) => computed(() => autoApproves(autoOff.value, room))
export function setAutoApprove(room: string, on: boolean): void {
  autoOff.value = withAutoApprove(autoOff.value, room, on)
  // (turned on while cards wait: they are allowed too)
  if (on) for (const r of approvalsIn(room)) answerApproval(r.id, 'allow')
}

const without = (ids: readonly string[]) => {
  const m = new Map(pendingApprovals.value)
  for (const id of ids) m.delete(id)
  pendingApprovals.value = m
}

/** An agent asks (main waits in the tool): a chat with auto-approval — allowed at once; else — when the person clicks on the card. */
export function askApproval(r: ApprovalRequest): Promise<ApprovalAnswer> {
  if (autoApproves(autoOff.value, r.room)) return Promise.resolve('allow')
  pendingApprovals.value = new Map(pendingApprovals.value).set(r.id, r)
  return new Promise((resolve) => waiting.set(r.id, resolve))
}
/** The person's answer to a card. */
export function answerApproval(id: string, a: ApprovalAnswer): void {
  if (!isApprovalAnswer(a)) return
  waiting.get(id)?.(a)
  waiting.delete(id)
  without([id])
}
/** A turn stopped: its cards taken away. */
export function dropApprovals(turn: string): void {
  const ids = [...pendingApprovals.value.values()].filter((r) => r.turn === turn).map((r) => r.id)
  for (const id of ids) {
    waiting.get(id)?.('gone')
    waiting.delete(id)
  }
  without(ids)
}
/** The cards of a chat. */
export const approvalsIn = (room: string): ApprovalRequest[] => [...pendingApprovals.value.values()].filter((r) => r.room === room)
