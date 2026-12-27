import { findFields, operationFor, schemaFields, typeText, type schemaFrom } from '../../../../../../shared/graphql/schema'
import type { AgentArgs } from '../../httpFeature'

const FOUND_MAX = 40
const TYPE_MAX = 8000
const given = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** What an agent asks of a schema, as text: a type, an operation written, a search, else how much there is. */
export function schemaAnswer(schema: ReturnType<typeof schemaFrom>, a: AgentArgs): string {
  const all = schemaFields(schema)
  if (given(a.type)) {
    const text = typeText(schema, given(a.type))
    if (!text) throw new Error(`В схеме нет типа «${given(a.type)}»`)
    return text.length > TYPE_MAX ? `${text.slice(0, TYPE_MAX)}\n…(обрезано, всего ${text.length} симв. — операции ищи через search)` : text
  }
  if (given(a.field)) {
    const f = all.find((x) => x.name === given(a.field))
    if (!f) throw new Error(`В схеме нет операции «${given(a.field)}» — найди её через search`)
    const op = operationFor(schema, f.kind, f.name)
    return `${f.kind} ${f.signature}${f.about ? `\n${f.about}` : ''}\n\n${op.text}\n\nvariables: ${JSON.stringify(op.variables)}`
  }
  const found = findFields(all, given(a.search))
  const count = `Операций: query — ${all.filter((x) => x.kind === 'query').length}, mutation — ${all.filter((x) => x.kind === 'mutation').length}`
  if (!found.length) return `Ничего не нашлось. ${count}`
  return [given(a.search) ? `Нашлось: ${found.length}` : count, ...found.slice(0, FOUND_MAX).map((f) => `${f.kind} ${f.signature}${f.deprecated ? ' [устарело]' : ''}`), ...(found.length > FOUND_MAX ? [`…ещё ${found.length - FOUND_MAX} — уточни search`] : [])].join('\n')
}
