import { locatorExpr, topLevelLine } from '../qaCode'
import { NO_ACTIONS, indent, lastAction, quote, type Wrapped } from './scenarioLines'

/** A typed field's line: its indent, its locator, the value as written (with its quotes), its comment. */
const FILL = /^(\s*)await\s+(.+)\.fill\((('|"|`)(?:\\.|(?!\4).)*\4)\)(\s*\/\/.*)?$/
/** The field's name a person reads: the step's words («в поле «…»»), its label / placeholder, else its number. */
function fieldName(locator: string, comment: string, n: number): string {
  const c = /в поле «([^»]+)»/.exec(comment)?.[1]
  if (c) return c
  // a test id's stem: «item-uom» of /^item-uom[-_]\d+$/, or the id as it is
  const tid = /getByTestId\(\/\^(.+?)\[-_\]/.exec(locator)?.[1]?.replace(/\\(.)/g, '$1') ?? /getByTestId\((['"`])(.+?)\1/.exec(locator)?.[2]
  if (tid) return tid
  const l = /getBy(?:Label|Placeholder)\((['"`])(.+?)\1/.exec(locator)?.[2] ?? /getByText\((['"`])(.+?)\1/.exec(locator)?.[2] ?? /hasText:\s*(['"`])(.+?)\1/.exec(locator)?.[2]
  return l ?? `Поле ${n}`
}
/**
 * The matrix: the scenario from its first page line run once per try — each typed field a `v.fN`; the fields
 * (their names, the values recorded, their locators) listed above it.
 */
export function matrixWrap(lines: string[]): Wrapped {
  if (lines.some((l) => /\bqa\.eachFile\(/.test(l))) return { error: 'Сценарий уже идёт с каждым файлом набора — матрица с этим не сочетается' }
  if (lines.some((l) => /\bqa\.layoutEach\(/.test(l))) return { error: 'Сценарий уже идёт на каждом экране (вёрстка «весь сценарий») — матрица с этим не сочетается. Переключите вёрстку на «на этой странице»' }
  const first = lines.findIndex((l) => /^\s*await\s+page\./.test(l))
  if (first < 0) return { error: NO_ACTIONS }
  // (the matrix wraps whole statements: an action inside a step's callback — from that step on)
  const start = topLevelLine(lines, first)
  const fields: string[] = []
  const body = lines.slice(start).map((l) => {
    const m = FILL.exec(l)
    if (!m) return l
    const id = `f${fields.length + 1}`
    // (a field held in a variable of the scenario: by its locator itself — the variable is not there yet at the head)
    fields.push(`  ${id}: { name: ${quote(fieldName(m[2], m[5] ?? '', fields.length + 1))}, value: ${m[3]}, field: () => ${locatorExpr(lines, m[2])} },`)
    return `${m[1]}await ${m[2]}.fill(v.${id})${m[5] ?? ''}`
  })
  if (!fields.length) return { error: 'В сценарии нет ввода в поля (строк «Ввести …») — матрице нечего перебирать. Запишите заполнение формы и сохранение' }
  const last = lastAction(lines)
  if (last < 0 || FILL.test(lines[last])) return { error: 'Сценарий кончается вводом — допишите сохранение (запись нажатия «Сохранить»)' }
  const out = [...lines.slice(0, start), 'await qa.fieldMatrix({', ...fields, '}, async (v) => {', ...indent(body), '}) // шаг: Матрица значений полей — каждое поле по очереди']
  return { code: out.join('\n') }
}

// ---------- the matrix's fields as the editor has them (read from the code, written back) ----------
/** A value of one's own: its label, its expression (a literal or gen.…), a value the form should refuse. */
export interface MxCase {
  label: string
  expr: string
  bad: boolean
}
export interface MxField {
  id: string
  name: string
  /** The recorded value as written (with its quotes). */
  value: string
  /** The field's locator (code). */
  field: string
  cases: MxCase[]
}
const LIT = String.raw`('|"|${'`'})(?:\\.|(?!\4).)*\4`
const FIELD_HEAD = new RegExp(String.raw`^\s*(f\d+): \{ name: ('(?:\\.|[^'])*'), value: (${LIT}), field: \(\) => (.*?)(?:, auto: (true|false))?(, cases: \[)?(?: \},)?\s*$`)
const CASE_LINE = /^\s*\{ label: ('(?:\\.|[^'])*'), value: (.*?)(, bad: true)? \},\s*$/
const unq = (s: string) => s.slice(1, -1).replace(/\\(.)/g, '$1')
/** The matrix's lines in the code (its head line, its «}, async (v) => {» line) and its fields. */
export function readMatrix(code: string): { from: number; to: number; fields: MxField[] } | undefined {
  const lines = code.split('\n')
  const from = lines.findIndex((l) => /^\s*await\s+qa\.fieldMatrix\(\{\s*$/.test(l))
  if (from < 0) return undefined
  const to = lines.findIndex((l, i) => i > from && /^\s*\}, async \(v\) => \{\s*$/.test(l))
  if (to < 0) return undefined
  const fields: MxField[] = []
  let cur: MxField | undefined
  for (const l of lines.slice(from + 1, to)) {
    const h = FIELD_HEAD.exec(l)
    if (h) {
      // (a scenario of before may say «auto: …» — no more: the values are one's own only)
      cur = { id: h[1], name: unq(h[2]), value: h[3], field: h[5], cases: [] }
      fields.push(cur)
      if (!h[7]) cur = undefined
      continue
    }
    const c = cur && CASE_LINE.exec(l)
    if (c && cur) cur.cases.push({ label: unq(c[1]), expr: c[2], bad: !!c[3] })
    else if (/^\s*\] \},\s*$/.test(l)) cur = undefined
  }
  return { from, to, fields }
}
/** The fields written back over the matrix's head (their values of their own one a line each). */
export function writeMatrix(code: string, fields: MxField[]): string {
  const at = readMatrix(code)
  if (!at) return code
  const lines = code.split('\n')
  const pad = /^\s*/.exec(lines[at.from])![0]
  const out: string[] = []
  for (const f of fields) {
    const head = `${pad}  ${f.id}: { name: ${quote(f.name)}, value: ${f.value}, field: () => ${f.field}`
    if (!f.cases.length) out.push(`${head} },`)
    else {
      out.push(`${head}, cases: [`)
      for (const c of f.cases) out.push(`${pad}    { label: ${quote(c.label)}, value: ${c.expr || "''"}${c.bad ? ', bad: true' : ''} },`)
      out.push(`${pad}  ] },`)
    }
  }
  return [...lines.slice(0, at.from + 1), ...out, ...lines.slice(at.to)].join('\n')
}
