/** A risky step an agent asks its owner about (shown as a card in the chat). */
export interface ApprovalRequest {
  id: string
  turn: string
  room: string
  agentName: string
  tool: string
  /** What it is, in a line (the tool and its arguments in short). */
  summary: string
}
/** The owner's answer: this once, to the end of the turn, no; `gone` — the card went away (the turn stopped). */
export const APPROVAL_ANSWERS = ['allow', 'allow-turn', 'deny', 'gone'] as const
export type ApprovalAnswer = (typeof APPROVAL_ANSWERS)[number]
export const isApprovalAnswer = (x: unknown): x is ApprovalAnswer => typeof x === 'string' && (APPROVAL_ANSWERS as readonly string[]).includes(x)

/**
 * A chat's auto-approval: on by default in every chat — its owner's agent does risky steps there unasked (a turn
 * another person called is still refused them). Kept on this computer as the chats where it was turned off.
 */
export const AUTO_APPROVE_OFF_KEY = 'qa.agent.autoApproveOff'
export const autoApproves = (offRooms: readonly string[], room: string): boolean => !offRooms.includes(room)
/** The list of chats with it off, after it was switched in one. */
export const withAutoApprove = (offRooms: readonly string[], room: string, on: boolean): string[] => (on ? offRooms.filter((r) => r !== room) : offRooms.includes(room) ? [...offRooms] : [...offRooms, room])

const SUMMARY_MAX = 200

/** A risky step in a line: the tool and its arguments (long ones cut). */
export function approvalSummary(tool: string, args: Record<string, unknown>): string {
  const parts = Object.entries(args).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
  const s = `${tool}${parts.length ? ` — ${parts.join('; ')}` : ''}`.replace(/\s+/g, ' ')
  return s.length > SUMMARY_MAX ? `${s.slice(0, SUMMARY_MAX - 1)}…` : s
}
