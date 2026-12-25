import { isRecord } from '../guards'
import { AGENT_PROVIDERS, type AgentProtocol, type AgentProviderId, type JsonObject } from './providers'
import { isThinkMode, type ThinkMode } from './workPrefs'

/**
 * The reasoning setting as JSON: what is added to a request (Claude Code — its settings) when reasoning is on or off.
 * Each provider has its own ready JSON; the person may write another in the AI's profile (a model's contract changed,
 * a server of one's own). The buttons and the JSON are two views of one choice.
 */

/** An AI's own choice: its mode (none — as for all) and the JSON written instead of the ready one. */
export interface ThinkChoice {
  think?: ThinkMode
  thinkOn?: string
  thinkOff?: string
}
/** What a turn sends: the JSON, and whether the person wrote it (then a refusal is shown, never worked around). */
export interface ThinkSend {
  json: JsonObject
  own: boolean
}

export const THINK_JSON_MAX = 4000
/** The fields a chat stands on: never replaced by the JSON (Claude Code's settings hold none of them). */
const REQUEST_LOCKED = ['model', 'messages', 'system', 'tools', 'stream'] as const
const LOCKED: Record<AgentProtocol, readonly string[]> = { 'claude-code': [], anthropic: REQUEST_LOCKED, openai: REQUEST_LOCKED, harness: REQUEST_LOCKED }

/** The JSON read: an object with none of the locked fields, or why not. */
export function parseThinkJson(text: string, provider: AgentProviderId): { json: JsonObject } | { error: string } {
  if (text.length > THINK_JSON_MAX) return { error: `Слишком длинный JSON (больше ${THINK_JSON_MAX} симв.)` }
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch (e) {
    return { error: `Не JSON: ${(e as Error).message}` }
  }
  if (!isRecord(v)) return { error: 'Нужен объект: { … }' }
  const locked = LOCKED[AGENT_PROVIDERS[provider].protocol].filter((k) => Object.hasOwn(v, k))
  if (locked.length) return { error: `Эти поля задаёт само приложение: ${locked.join(', ')}` }
  return { json: v }
}

const OWN_KEY = { on: 'thinkOn', off: 'thinkOff' } as const satisfies Record<Exclude<ThinkMode, 'model'>, keyof ThinkChoice>

/** What a mode sends to this provider (none — nothing is sent). */
export function thinkSendOf(c: ThinkChoice, provider: AgentProviderId, mode: ThinkMode): ThinkSend | undefined {
  if (mode === 'model') return undefined
  const own = c[OWN_KEY[mode]]
  const read = own ? parseThinkJson(own, provider) : undefined
  if (read && 'json' in read) return { json: read.json, own: true }
  const ready = AGENT_PROVIDERS[provider].think?.[mode]
  return ready && { json: ready, own: false }
}
/** The JSON of a mode as its field shows it: the person's own as written, else the ready one ('' — nothing is sent). */
export function thinkText(c: ThinkChoice, provider: AgentProviderId, mode: ThinkMode): string {
  if (mode === 'model') return ''
  const own = c[OWN_KEY[mode]]
  if (own) return own
  const ready = AGENT_PROVIDERS[provider].think?.[mode]
  return ready ? JSON.stringify(ready, null, 2) : ''
}
/** The mode's JSON is the person's own (it may be put back to the ready one). */
export const isOwnThink = (c: ThinkChoice, mode: ThinkMode): boolean => mode !== 'model' && !!c[OWN_KEY[mode]]
export function withoutOwnThink(c: ThinkChoice, mode: ThinkMode): ThinkChoice {
  const next = { ...c }
  if (mode !== 'model') delete next[OWN_KEY[mode]]
  return next
}

/** The same data whatever the order of its keys and its spaces. */
const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join()}]` : isRecord(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join()}}` : JSON.stringify(v)

/**
 * The JSON edited while `mode` was shown: the button follows it — nothing left → as the model does; the JSON of on or
 * off → that one; anything else → the person's own JSON of the mode shown (shown none → on).
 */
export function withThinkText(c: ThinkChoice, provider: AgentProviderId, mode: ThinkMode, text: string): { choice: ThinkChoice } | { error: string } {
  if (!text.trim()) return { choice: { ...c, think: 'model' } }
  const read = parseThinkJson(text, provider)
  if ('error' in read) return read
  if (!Object.keys(read.json).length) return { choice: { ...c, think: 'model' } }
  const typed = canonical(read.json)
  for (const m of ['on', 'off'] as const) {
    const ready = AGENT_PROVIDERS[provider].think?.[m]
    if (ready && canonical(ready) === typed) return { choice: { ...withoutOwnThink(c, m), think: m } }
    const now = thinkSendOf(c, provider, m)
    if (now && canonical(now.json) === typed) return { choice: { ...c, think: m, ...(now.own ? { [OWN_KEY[m]]: text.trim() } : {}) } }
  }
  const to = mode === 'off' ? 'off' : 'on'
  return { choice: { ...c, think: to, [OWN_KEY[to]]: text.trim() } }
}

/** The choice of a profile as kept: an unknown mode or a JSON not readable for its provider — left out. */
export function cleanThinkChoice(x: ThinkChoice, provider: AgentProviderId): ThinkChoice {
  const json = (v: unknown) => (typeof v === 'string' && v.trim() && 'json' in parseThinkJson(v, provider) ? v.trim() : undefined)
  const [on, off] = [json(x.thinkOn), json(x.thinkOff)]
  return { ...(isThinkMode(x.think) ? { think: x.think } : {}), ...(on ? { thinkOn: on } : {}), ...(off ? { thinkOff: off } : {}) }
}
