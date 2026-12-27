import { areasOf, TOOL_AREAS, type ToolArea, type ToolMeta } from './toolPolicy'
import type { AreaTitles } from './spec/areas'
import { areaRules, rulesText, type AreaData } from './spec/compile'
import { componentsText } from './parts/components'

/**
 * How an agent comes to a tool, step by step, paying for what it looks at only: the areas (a line each) → the tools
 * that fit the task (a name and a line each, found by words or by area) → the chosen ones in full (what they do, their
 * parameters, the area's rules) and loaded → called.
 */

/** A tool as the finder sees it. */
export type FoundTool = ToolMeta & { description: string; inputSchema?: { properties?: Record<string, unknown>; required?: readonly string[] } }

const FOUND_MAX = 15
const BRIEF_MAX = 140

/** A tool's line: its description's first sentence. */
export function toolBrief(description: string): string {
  const first = description.split(/(?<=[.!?])\s|:\s|\n/)[0].trim()
  return first.length > BRIEF_MAX ? `${first.slice(0, BRIEF_MAX - 1).trimEnd()}…` : first
}
const line = (t: FoundTool, loaded: ReadonlySet<string>) => `- ${t.name} — ${toolBrief(t.description)}${loaded.has(t.name) ? ' (подключён)' : ''}`

/** A word's stem for matching (Russian endings vary: the first letters are enough). */
const stem = (w: string) => w.slice(0, Math.max(4, Math.min(6, w.length - 2)))
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}_]{3,}/gu) ?? []

/** The tools that fit: by words of the task (the best first), or an area's all; with no ask — the areas. */
export function findTools(all: readonly FoundTool[], ask: { query?: string; area?: string }, loaded: ReadonlySet<string>, titles: AreaTitles): string {
  const pool = all.filter((t) => !t.atHand)
  if (ask.area) {
    const area = TOOL_AREAS.find((a) => a === ask.area)
    if (!area) throw new Error(`Нет области «${ask.area}» — tools_find без параметров покажет области`)
    const list = pool.filter((t) => areasOf(t).includes(area))
    return list.length ? [`${area} — ${titles[area] ?? area}:`, ...list.map((t) => line(t, loaded))].join('\n') : `В области ${area} инструментов нет`
  }
  const q = wordsOf(ask.query ?? '').map(stem)
  if (!q.length) return areasText(pool, titles)
  const scored = pool
    .map((t) => {
      const name = t.name.toLowerCase()
      const text = `${name.replace(/_/g, ' ')} ${t.description.toLowerCase()} ${areasOf(t).map((a) => (titles[a] ?? '').toLowerCase()).join(' ')}`
      return { t, score: q.reduce((n, w) => n + (name.includes(w) ? 3 : 0) + (text.includes(w) ? 1 : 0), 0) }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.length
    ? [...scored.slice(0, FOUND_MAX).map((x) => line(x.t, loaded)), scored.length > FOUND_MAX ? `…ещё ${scored.length - FOUND_MAX} — уточни слова или area` : ''].filter(Boolean).join('\n')
    : `По «${ask.query}» ничего — области:\n${areasText(pool, titles)}`
}
/** The areas, a line each, with how many tools are there. */
function areasText(pool: readonly FoundTool[], titles: AreaTitles): string {
  return TOOL_AREAS.map((a) => ({ a, n: pool.filter((t) => areasOf(t).includes(a)).length }))
    .filter((x) => x.n)
    .map((x) => `- ${x.a} (${x.n}) — ${titles[x.a] ?? x.a}`)
    .join('\n')
}

/** The tools to load by names or an area's (the unknown names said). */
export function toolsToLoad(all: readonly FoundTool[], ask: { names?: readonly string[]; area?: string }): { tools: FoundTool[]; unknown: string[] } {
  const byName = new Map(all.map((t) => [t.name, t]))
  const names = ask.names ?? []
  const area = ask.area ? TOOL_AREAS.find((a) => a === ask.area) : undefined
  if (ask.area && !area) throw new Error(`Нет области «${ask.area}»`)
  const tools = [...names.map((n) => byName.get(n)).filter((t): t is FoundTool => !!t), ...(area ? all.filter((t) => areasOf(t).includes(area) && !t.atHand) : [])]
  return { tools: [...new Map(tools.map((t) => [t.name, t])).values()], unknown: names.filter((n) => !byName.has(n)) }
}

/** The loaded tools in full: what each does, its parameters; the rules of their areas (each once) and the data they speak of. */
export function loadedText(tools: readonly FoundTool[], unknown: readonly string[], data: AreaData = {}): string {
  const params = (t: FoundTool) => {
    const props = Object.keys(t.inputSchema?.properties ?? {})
    const req = new Set(t.inputSchema?.required ?? [])
    return props.length ? ` Параметры: ${props.map((p) => (req.has(p) ? `${p}*` : p)).join(', ')}.` : ''
  }
  const guides = new Map(tools.flatMap((t) => (t.guide ? [[t.guide.id, t.guide.text] as const] : [])))
  const areas = [...new Set(tools.flatMap((t) => areasOf(t)))] as ToolArea[]
  return [
    tools.length ? `Подключены (вызывать со следующего шага):` : 'Ничего не подключено',
    ...tools.map((t) => `- ${t.name}: ${t.description}${params(t)}`),
    ...[...guides].map(([id, text]) => `<guide of="${id}">\n${text}\n</guide>`),
    unknown.length ? `Нет таких: ${unknown.join(', ')} — tools_find` : '',
    rulesText(areaRules(areas, data.rules)),
    componentsText(areas, data),
  ]
    .filter(Boolean)
    .join('\n')
}
