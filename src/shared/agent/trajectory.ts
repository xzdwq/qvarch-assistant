/**
 * An agent's turn step by step (as a harness's trajectory): the instructions and the context it was given, the
 * question, each step of the model (its words) and each tool it called (what with, what came back), the answer —
 * each with when it began and how long it took (from the turn's start). Kept in the document's journal: short —
 * the turn's steps at most, each text cut; the latest turns only keep theirs (the journal of a shared note goes to
 * everyone of it).
 */
export const TRAJ_KINDS = ['system', 'context', 'user', 'model', 'tool', 'answer', 'error'] as const
export type TrajKind = (typeof TRAJ_KINDS)[number]

export interface TrajStep {
  kind: TrajKind
  /** When it began, ms from the turn's start. */
  at: number
  /** How long it took, ms. */
  ms: number
  /** Its words: the model's, the question, the answer; a tool's arguments. */
  text: string
  /** A tool's name. */
  tool?: string
  /** What the tool gave back. */
  result?: string
  /** A tool failed. */
  failed?: boolean
  /** The model's reasoning in this step: in the owner's own record only, never in the shared journal (`trajStep` drops it). */
  thought?: string
}

/** What a model's step says when the model said nothing. */
const NO_WORDS = '(без слов)'
const ONLY_CALLS = '(только вызов инструментов'
export const modelText = (text: string, calls: number): string => text || (calls ? `${ONLY_CALLS}: ${calls})` : NO_WORDS)
/** The model's own words of a step ('' — it said none). */
export const saidWords = (s: Pick<TrajStep, 'text'>): string => (s.text === NO_WORDS || s.text.startsWith(ONLY_CALLS) ? '' : s.text)

/** A turn keeps this many steps (a long one — its first ones and its end). */
export const TRAJ_STEPS_MAX = 40
/** Of a long turn, this many last steps are kept (the rest — its first ones). */
export const TRAJ_TAIL_KEPT = 6
/** A step's text kept, characters. */
export const TRAJ_TEXT_MAX = 240
/** This many latest turns keep their steps (older ones — their summary only). */
export const TRAJ_TURNS_KEPT = 12

const cut = (s: string, n = TRAJ_TEXT_MAX) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}
/** A step as kept: its texts cut, its times whole numbers. */
export const trajStep = (s: TrajStep): TrajStep => ({
  kind: s.kind,
  at: Math.max(0, Math.round(s.at)),
  ms: Math.max(0, Math.round(s.ms)),
  text: cut(s.text),
  ...(s.tool ? { tool: s.tool } : {}),
  ...(s.result !== undefined ? { result: cut(s.result) } : {}),
  ...(s.failed ? { failed: true } : {}),
})
/** A turn's steps as kept: at most TRAJ_STEPS_MAX — its beginning and its last ones (where it ended). */
export function keptSteps(steps: readonly TrajStep[]): TrajStep[] {
  const all = steps.map(trajStep)
  if (all.length <= TRAJ_STEPS_MAX) return all
  return [...all.slice(0, TRAJ_STEPS_MAX - TRAJ_TAIL_KEPT), ...all.slice(-TRAJ_TAIL_KEPT)]
}

/**
 * Which way a step's text went: into the model (its instructions, the context, the question — and what a tool gave
 * back), out of it (its words, the answer, a tool's arguments), or the app's own (an error).
 */
export const TRAJ_FLOWS = ['toAi', 'fromAi', 'app'] as const
export type TrajFlow = (typeof TRAJ_FLOWS)[number]
/** The flow of a step's own text (`text`); a tool's `result` always went into the model. */
export const TRAJ_TEXT_FLOW: Record<TrajKind, TrajFlow> = { system: 'toAi', context: 'toAi', user: 'toAi', model: 'fromAi', tool: 'fromAi', answer: 'fromAi', error: 'app' }

/** The lanes of the time bar: which kinds go to which. */
export const TRAJ_LANES = { context: ['system', 'context', 'user'], model: ['model', 'answer', 'error'], tools: ['tool'] } as const satisfies Record<string, readonly TrajKind[]>
export type TrajLane = keyof typeof TRAJ_LANES
export const laneOf = (k: TrajKind): TrajLane => (Object.keys(TRAJ_LANES) as TrajLane[]).find((l) => (TRAJ_LANES[l] as readonly TrajKind[]).includes(k))!
