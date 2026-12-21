/**
 * What a chat's row says first, of the work in it: waiting for the person (an agent's risky step to allow, a harness's
 * plan or question), an agent at work, new messages, nothing. One status a row, the most pressing one.
 */
export const CHAT_STATUSES = ['waiting', 'working', 'unread', 'idle'] as const
export type ChatStatus = (typeof CHAT_STATUSES)[number]

/** What is known of a chat for its status. */
export interface ChatStatusFacts {
  /** Risky steps waiting for a yes. */
  approvals: number
  /** A harness run waits for the person. */
  harnessWaits: boolean
  /** One of the person's agents works there now. */
  working: boolean
  unread: number
}

/** A chat's status: the person needed outweighs the work, the work — the news. */
export function chatStatusOf(f: ChatStatusFacts): ChatStatus {
  if (f.approvals > 0 || f.harnessWaits) return 'waiting'
  if (f.working) return 'working'
  return f.unread > 0 ? 'unread' : 'idle'
}

/** How the panel's list orders the statuses on top (the person needed first); the rest keep their order. */
export const STATUS_RANK: Record<ChatStatus, number> = { waiting: 0, working: 1, unread: 2, idle: 2 }

/** The chats waiting for the person, the ones at work — counted for the badge on the logo. */
export function statusCounts(statuses: Iterable<ChatStatus>): Record<ChatStatus, number> {
  const n: Record<ChatStatus, number> = { waiting: 0, working: 0, unread: 0, idle: 0 }
  for (const s of statuses) n[s]++
  return n
}
