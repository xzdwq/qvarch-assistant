/**
 * Messages written to an agent while its turn goes on: they wait in the turn's queue and reach the model with the
 * next step's results (it may change course), instead of starting a second turn.
 */
import type { Caller } from './trigger'

/** A message is cut to this many characters. */
export const STEER_MAX = 4000

/** A message as the model reads it. */
export const steerText = (name: string, text: string): string => `Новое сообщение от ${name}: ${text.trim().slice(0, STEER_MAX)}`

/** The queue's messages, all at once and in order (the queue emptied); none — undefined. */
export function takeSteer(queue: string[]): string | undefined {
  if (!queue.length) return undefined
  return queue.splice(0).join('\n')
}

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
