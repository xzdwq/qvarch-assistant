import type { PackInput } from '../contextPack'
import type { SpecState } from './compile'
import type { Rule } from './rules'

/**
 * A part of an agent's context as a module (`shared/agent/parts/*.ts`, its `part`): the tag it is said in, how it is
 * made from the turn, the rules about it. The pack and the rules are made of the parts found — a part gone takes its
 * rules along; a rule naming a `<tag>` no part says fails the tests.
 */
export interface ContextPart {
  tag: string
  /** The tags said inside it (its rules may name them). */
  inner?: readonly string[]
  /** The system part (steady, cached — the role, the rules, the data they speak of) or the message. */
  side: 'system' | 'prompt'
  /** Its place in its side (the steady first). */
  order: number
  /** It takes the size the other parts of its side leave (the document). */
  fills?: true
  rules?: readonly Rule[]
  /** The part said ('' — nothing to say this turn). */
  say(i: PartInput): string
}

/** What a part is made from: the pack's input, the turn's state, the size left to it (a part that fills). */
export interface PartInput {
  p: PackInput
  s: SpecState
  rest: number
}
