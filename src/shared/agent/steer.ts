/**
 * Messages written to an agent while its turn goes on: they wait in the turn's queue and reach the model with the
 * next step's results (it may change course), instead of starting a second turn.
 */
import { CHAT_TEXT_MAX } from '../transport/chat'
import type { Caller } from './trigger'

/** A message reaches the model whole: as long as a chat's message may be. */
export const STEER_MAX = CHAT_TEXT_MAX

/** A message as the model reads it (longer than any chat's one — cut, and said so). */
export function steerText(name: string, text: string): string {
  const t = text.trim()
  return `Новое сообщение от ${name}: ${t.length > STEER_MAX ? `${t.slice(0, STEER_MAX)}…\n[обрезано: показано ${STEER_MAX} из ${t.length} символов]` : t}`
}

/**
 * A turn's messages on their way to its model: waiting for the next step's results, then told with them — and read
 * only once the model has answered after that (its step may fail, the steps may run out).
 */
export class SteerQueue {
  private waiting: string[] = []
  private told: string[] = []
  add(text: string): void {
    this.waiting.push(text)
  }
  /** The waiting ones, all at once and in order (none — undefined): told now, not read yet. */
  take(): string | undefined {
    if (!this.waiting.length) return undefined
    const text = this.waiting.join('\n')
    this.told.push(...this.waiting)
    this.waiting = []
    return text
  }
  /** The model answered: what it was told is read. */
  read(): void {
    this.told = []
  }
  /** How many of the last messages the model never read. */
  get missed(): number {
    return this.told.length + this.waiting.length
  }
}
/** Which of the messages written to a turn its model never read (`missed` — how many of the last ones). */
export const missedSteers = <T>(written: readonly T[], missed = 0): T[] => (missed > 0 ? written.slice(-missed) : [])

/** Who called an agent's turn: the agent and the caller (its rights in the turn). */
interface TurnCall {
  agent: string
  caller: Caller
}
/**
 * A message joins the turn going on only when it is to the same agent from the same kind of caller: the turn's tools
 * are given by its caller, so another person's words never run with the owner's rights (nor the other way).
 */
export const joinsTurn = (running: TurnCall | undefined, called: TurnCall): boolean => !!running && running.agent === called.agent && running.caller === called.caller

/** An agent at work in a room as the chat shows it: its name and its step now. */
export interface AgentWorking {
  name: string
  tool?: string
  waiting?: boolean
}
/** One agent's turn going on in a room (several agents may work in one room at once, each its own turn). */
export interface AgentAtWork {
  room: string
  agent: string
  name: string
  turn: string
  caller: Caller
  /** When the turn started (shown as a time, not a ticking count). */
  since?: number
}
/** One turn's line (the panel's «at work» list): what it does now. */
export const turnStatusText = (step: Pick<AgentStepNote, 'tool' | 'waiting'> | undefined): string => (step?.waiting ? 'ждёт подтверждения' : step?.tool ? `вызывает ${step.tool}…` : 'думает…')
/**
 * A room's agents at work as one line: their names; waiting for a yes when any one waits (the person is needed);
 * else the tool of the first one calling one.
 */
export function roomWorking(works: readonly AgentAtWork[], steps: ReadonlyMap<string, Pick<AgentStepNote, 'tool' | 'waiting'>>): AgentWorking | undefined {
  if (!works.length) return undefined
  const name = [...new Set(works.map((w) => w.name))].join(', ')
  const notes = works.map((w) => steps.get(w.turn)).filter((s) => !!s)
  if (notes.some((s) => s.waiting)) return { name, waiting: true }
  const tool = notes.find((s) => s.tool)?.tool
  return tool ? { name, tool } : { name }
}
/** The line over the chat's input while an agent works. */
export const agentStatusText = (w: AgentWorking): string => (w.waiting ? `${w.name} ждёт подтверждения` : w.tool ? `${w.name} вызывает ${w.tool}…` : `${w.name} думает…`)

/** What a turn is doing now, for the line over the chat's input. */
export interface AgentStepNote {
  turn: string
  room: string
  /** The tool it calls now (none — it thinks). */
  tool?: string
  /** It waits for the person's yes. */
  waiting?: boolean
}
