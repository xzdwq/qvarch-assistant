/**
 * The status bar's AI light, of every chat at once: the person needed (a risky step to allow, a harness's plan or
 * question) outweighs the work; one turn says who does what now, several — how many. A click opens the chat first in
 * line; the tooltip lists them all.
 */

const AI_PULSE_STATES = ['waiting', 'working'] as const
export type AiPulseState = (typeof AI_PULSE_STATES)[number]

/** A chat waiting for the person: what it waits for. */
export interface PulseWait {
  room: string
  title: string
  why: string
}
/** A turn going on: its chat, its agent, what it does now. */
export interface PulseTurn {
  room: string
  title: string
  agent: string
  doing: string
}
export interface AiPulse {
  state: AiPulseState
  /** The bar's short text. */
  text: string
  /** The tooltip: every chat, a line each. */
  hint: string
  /** The chat a click opens. */
  room: string
}

const TITLE_MAX = 28
const short = (s: string) => (s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX - 1).trimEnd()}…` : s)

/** The light now (none — the AI does nothing and waits for nobody). */
export function aiPulse(waits: readonly PulseWait[], turns: readonly PulseTurn[]): AiPulse | undefined {
  if (waits.length) {
    return {
      state: 'waiting',
      text: waits.length > 1 ? `ИИ ЖДЁТ · ${waits.length}` : `ИИ ЖДЁТ · ${short(waits[0].title)}`,
      hint: ['ИИ ждёт вас — открыть:', ...waits.map((w) => `${w.title} — ${w.why}`), ...turns.map(turnLine)].join('\n'),
      room: waits[0].room,
    }
  }
  if (!turns.length) return undefined
  return {
    state: 'working',
    text: turns.length > 1 ? `ИИ РАБОТАЕТ · ${turns.length}` : `ИИ · ${turns[0].agent} · ${turns[0].doing}`,
    hint: ['ИИ работает — открыть:', ...turns.map(turnLine)].join('\n'),
    room: turns[0].room,
  }
}
const turnLine = (t: PulseTurn) => `${t.title} — ${t.agent}: ${t.doing}`
