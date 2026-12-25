import type { TraceLine } from './agentLoop'
import type { DocMemory } from './docAi'
import type { Touch } from './touches'
import type { TrajStep } from './trajectory'
import type { ChatDocsSaid, PackLink, PackMessage } from './contextPack'
import type { Caller } from './trigger'
import type { TurnHarness } from './harness/report'
import type { HarnessTold } from './harness/model'
import type { TurnUsage } from './usage'
import type { AppContextSnapshot } from './appContext'
import type { ThinkMode } from './workPrefs'

/**
 * An agent's turn as the window asks main for it (the window knows the chat and the note) and as main answers it
 * (the agent runs there: the model, the tools).
 */
export interface TurnRequest {
  /** The turn's own id (to stop it). */
  turn: string
  profile: string
  /** The agent as the chat knows it (it writes there by this id). */
  agent: string
  /** Its name in the chat (its lines in the notes are marked with it). */
  agentName: string
  caller: Caller
  room: string
  /** Whose agent it is, by name. */
  owner: string
  /** The note the chat is in (none — a chat of its own). */
  doc?: { title: string; path: string; text: string }
  /** The note's links, each said in a line; `full` — what `link_read` gives (a task's description…). */
  links: Array<PackLink & { full?: string }>
  folder: string[]
  /** A panel chat's other documents and folders in the notebook. */
  chatDocs?: ChatDocsSaid
  /** The discussion as loaded (the question among them). */
  messages: PackMessage[]
  question: number
  /** The document's AI memory (docAi), and whether this turn may change it (one's own call, or a shared note). */
  memory?: { memory?: DocMemory; writable: boolean }
  /**
   * A harness turn: its mode and the work's data (`HarnessTold`); its tools given; the blocks its criteria are checked
   * by (the harness runs them — the agent does not, mid-turn).
   */
  harness?: HarnessTold & { checks?: Array<{ path: string; block: string }> }
  /** Where the chat is: in a note (a document's discussion) or in the agent panel (the app's chat). None — 'doc'. */
  surface?: TurnSurface
  /** Where the person is in the app as the turn starts (an app chat, its owner's call only). */
  app?: AppContextSnapshot
  /** Folders of the owner's computer the chat was given (its agent reads there; its owner's call only). */
  places?: string[]
  /** Whether its model is asked to reason (the chat's, the AI's or the common setting; none — as the model does). */
  think?: ThinkMode
  /** A fork's work (sent by `chat_fork`): it sends no forks of its own. */
  forked?: boolean
}
/** Where a chat is: in a note, or in the agent panel (the app's). */
export type TurnSurface = 'doc' | 'app'
/** What a turn may reach of its owner's app: by who called it, and from where. */
export interface TurnScope {
  /** Told where the owner is (the section, what is open). */
  app: boolean
  /** The note open in the owner's notebook becomes the turn's document. */
  focusNote: boolean
  /** May show the owner's window elsewhere. */
  navigate: boolean
  /** May ask for risky steps (the owner confirms each). */
  risky: boolean
}
export function turnScope(caller: Caller, surface: TurnSurface = 'doc'): TurnScope {
  const owner = caller === 'owner'
  return { app: owner && surface === 'app', focusNote: owner && surface === 'app', navigate: owner, risky: owner }
}
export interface TurnAnswer {
  text: string
  trace: TraceLine[]
  /** Said along with the answer (stopped, cut short). */
  note?: string
  /** The turn failed (no answer). */
  error?: string
  /** It was stopped (by the person, the app closing). */
  stopped?: boolean
  /** How many of the last messages written to it meanwhile its model never read (its last step was taken, it failed): they are answered anew. */
  steerMissed?: number
  /** What its calls touched (the journal's graph). */
  touches?: Touch[]
  /** The turn step by step (the journal's trajectory). */
  steps?: TrajStep[]
  /** A harness turn: the plan or the report it gave. */
  harness?: TurnHarness
  /** What it cost (when its provider says). */
  usage?: TurnUsage
}

/**
 * What a tool may do, as a caller other than the agent's owner is allowed: read (the owner's notes too), change the
 * note the chat is in (a shared one), change other notes, run (tests, the browser).
 */
export const TOOL_ACCESS = ['read', 'doc', 'write', 'run'] as const
export type ToolAccess = (typeof TOOL_ACCESS)[number]
/** Whether a caller may use a tool of this access (the owner — any; anyone else — reading and the shared note). */
export const mayUse = (caller: Caller, access: ToolAccess): boolean => caller === 'owner' || access === 'read' || access === 'doc'
