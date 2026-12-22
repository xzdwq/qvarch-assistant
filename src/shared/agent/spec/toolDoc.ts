/**
 * A tool's description, one shape for every tool: what it does; when to call it; when not (and what instead); what
 * it answers; the rules it works by — by their ids, said in `<rules>` (a tool repeats no rule: it points to it).
 * Parameters are said in the schema, each where it is.
 */
export interface ToolDoc {
  does: string
  when?: string
  not?: string
  returns?: string
  /** The ids of rules — general or of an area's module (each checked by the tests to exist where the tool is). */
  rules?: readonly string[]
}

/** The marks the parts are said with (the model reads them the same in every tool). */
const MARK = { when: 'Когда', not: 'Не для', returns: 'Ответ', rules: 'Правила' } as const

const sentence = (s: string) => {
  const t = s.trim()
  return /[.!?…]$/.test(t) ? t : `${t}.`
}

/** The description as the model reads it: a line — the parts in their order, each marked. */
export function toolDoc(d: ToolDoc): string {
  return [
    sentence(d.does),
    d.when && `${MARK.when}: ${sentence(d.when)}`,
    d.not && `${MARK.not}: ${sentence(d.not)}`,
    d.returns && `${MARK.returns}: ${sentence(d.returns)}`,
    d.rules?.length && `${MARK.rules}: ${d.rules.join(', ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** The rules a description points to (read back from its text: a test checks each is given wherever the tool is). */
export const rulesOfDoc = (description: string): string[] => description.match(new RegExp(`${MARK.rules}: ([\\w.-]+(?:, [\\w.-]+)*)\\.$`))?.[1].split(', ') ?? []
