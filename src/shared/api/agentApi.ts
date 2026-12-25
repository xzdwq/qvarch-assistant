import type { AgentProfile, AgentProfileView } from '../agent/profiles'
import type { TurnAnswer, TurnRequest } from '../agent/turn'
import type { TurnLog } from '../agent/turnLog'
import type { OpenTurn } from '../agent/openTurn'
import type { AgentStepNote } from '../agent/steer'
import type { AgentWorkNote } from '../agent/workFeed'
import type { HarnessSettings } from '../agent/harness/constants'
import type { HarnessRun } from '../agent/harness/model'
import type { HarnessGuide } from '../agent/harness/guides'

/** AI agents: the person's profiles, turns run by chats, the harness (its settings, runs and guides). */
export interface QaAgentApi {
  /** This person's AI agents (their keys never come back — only whether one is kept). */
  agentProfiles(): Promise<AgentProfileView[]>
  /** A profile saved; `key` — kept encrypted ('' — taken away; none — the old one stays). */
  agentSave(profile: AgentProfile, key?: string): Promise<AgentProfileView[]>
  agentRemove(id: string): Promise<AgentProfileView[]>
  /** The models a profile may run (checks the connection and the key). */
  agentModels(id: string): Promise<string[]>
  /** An agent's turn (a chat called it): its answer when done. */
  agentRun(req: TurnRequest): Promise<TurnAnswer>
  /** A chat's name by the profile's model from its first question and answer ('' — none). */
  agentTitle(profile: string, question: string, answer: string): Promise<string>
  agentStop(turn: string): void
  /** The notes' hidden texts (blocks with `hide`) — masked in whatever the AI is given; kept in memory only. */
  agentHidden(secrets: string[]): void
  /** A turn's full record — what went to the model and what it said (only the turns this computer ran). */
  agentTurnLog(turn: string): Promise<TurnLog | undefined>
  /** A message to a turn going on (its model reads it at its next step): taken, or not (then — a turn of its own). */
  agentSteer(turn: string, name: string, text: string): Promise<boolean>
  /** What an agent's turn is doing now (calls a tool, thinks, waits for a yes). */
  onAgentStep(cb: (s: AgentStepNote) => void): () => void
  /** An agent's work as it goes: its reasoning, its words between the tools, each tool (as it begins, as it ends). */
  onAgentWork(cb: (n: AgentWorkNote) => void): () => void
  /** The turns the last run's closing cut (once: the next call — none). */
  agentLeftOver(): Promise<OpenTurn[]>
  /** The harness: its settings (a new chat's), each room's own (set in its chat), each room's last run (kept after every step). */
  harnessState(): Promise<{ settings: HarnessSettings; rooms: Record<string, HarnessSettings>; runs: HarnessRun[] }>
  harnessSaveSettings(s: HarnessSettings): Promise<HarnessSettings>
  harnessSaveRoomSettings(room: string, s: HarnessSettings): Promise<HarnessSettings>
  harnessSaveRun(run: HarnessRun): Promise<void>
  harnessDropRun(room: string): Promise<void>
  /** The harness's instructions for kinds of tasks (the app's set and the person's): listed, saved, deleted, back to the app's text. */
  harnessGuides(): Promise<HarnessGuide[]>
  harnessGuideSave(g: HarnessGuide): Promise<HarnessGuide[]>
  harnessGuideRemove(id: string): Promise<HarnessGuide[]>
  harnessGuideReset(id: string): Promise<HarnessGuide[]>
}
