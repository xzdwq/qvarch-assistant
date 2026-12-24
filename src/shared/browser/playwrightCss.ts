/**
 * A CSS selector with Playwright's own pseudo-classes (`:has-text("…")`, `:text("…")`, `:text-is("…")`,
 * `:text-matches("…")`, `:visible`), taken apart: what the browser matches by itself stays CSS, the rest — tests a
 * page does by its own hand (preload/agent/queryCss.ts).
 */

/** The pseudo-classes that compare an element's text. */
export const TEXT_PSEUDOS = ['has-text', 'text', 'text-is', 'text-matches'] as const
export type TextPseudo = (typeof TEXT_PSEUDOS)[number]
/** The browser's own ones that take selectors: they may hold Playwright's inside. */
const NESTING = ['has', 'is', 'where', 'not'] as const
export type NestingPseudo = (typeof NESTING)[number]

export type CssTest = { by: 'text'; how: TextPseudo; text: string; flags: string } | { by: 'visible' } | { by: 'nested'; how: NestingPseudo; list: CssPath[] }
export type Combinator = ' ' | '>' | '+' | '~'
/** One element of a path: how it stands to the one before it (the first — to the element it is looked for from). */
export interface CssStep {
  rel: Combinator
  /** The part the browser matches ('' — any element). */
  css: string
  tests: CssTest[]
}
export type CssPath = CssStep[]

const OWN = new RegExp(`:(${TEXT_PSEUDOS.join('|')})\\(|:visible(?![\\w-])`)
/** Whether a selector has anything the browser does not know. */
export const isPlaywrightCss = (css: string): boolean => OWN.test(css)

const isOneOf = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v)
/** The end of a quoted string or of a pair of brackets begun at `i` (the place after it). */
function endOf(s: string, i: number): number {
  const close = { '(': ')', '[': ']' }[s[i]]
  for (let k = i + 1; k < s.length; k++) {
    if (s[k] === '\\') k++
    else if (s[k] === (close ?? s[i])) return k + 1
    else if (close && /["'([]/.test(s[k])) k = endOf(s, k) - 1
  }
  throw new Error(`Не разобрать селектор (не закрыто «${s[i]}»): ${s}`)
}
/** A pseudo-class's arguments: quoted strings, or words as they are. */
function wordsOf(arg: string): string[] {
  const out: string[] = []
  for (let i = 0; i < arg.length; ) {
    if (/[\s,]/.test(arg[i])) i++
    else if (/["']/.test(arg[i])) {
      const end = endOf(arg, i)
      out.push(arg.slice(i + 1, end - 1).replace(/\\(.)/g, '$1'))
      i = end
    } else return [...out, arg.slice(i).trim()]
  }
  return out
}

/** A selector's paths (its parts between commas). */
export function parsePlaywrightCss(src: string): CssPath[] {
  const list: CssPath[] = []
  let path: CssPath = []
  let step: CssStep = { rel: ' ', css: '', tests: [] }
  const empty = () => !step.css && !step.tests.length
  const endStep = (rel: Combinator) => {
    if (!empty()) path.push(step)
    step = { rel, css: '', tests: [] }
  }
  const endPath = () => {
    endStep(' ')
    if (!path.length) throw new Error(`Не разобрать селектор (пусто): ${src}`)
    list.push(path)
    path = []
  }
  for (let i = 0; i < src.length; ) {
    const ch = src[i]
    const gap = /^\s*([>+~])\s*|^\s+/.exec(src.slice(i))
    if (gap) {
      endStep((gap[1] as Combinator | undefined) ?? (empty() ? step.rel : ' '))
      i += gap[0].length
    } else if (ch === ',') {
      endPath()
      i++
    } else if (ch === '\\') {
      step.css += src.slice(i, i + 2)
      i += 2
    } else if (ch === '[') {
      const end = endOf(src, i)
      step.css += src.slice(i, end)
      i = end
    } else if (ch === ':') {
      const name = /^::?([\w-]*)/.exec(src.slice(i))!
      const open = i + name[0].length
      const end = src[open] === '(' ? endOf(src, open) : open
      const arg = src.slice(open + 1, end - 1)
      const known = name[1]
      if (known === 'visible') step.tests.push({ by: 'visible' })
      else if (isOneOf(TEXT_PSEUDOS, known)) {
        const [text = '', flags = ''] = wordsOf(arg)
        step.tests.push({ by: 'text', how: known, text, flags })
      } else if (isOneOf(NESTING, known) && isPlaywrightCss(arg)) step.tests.push({ by: 'nested', how: known, list: parsePlaywrightCss(arg) })
      else step.css += src.slice(i, end)
      i = end
    } else {
      step.css += ch
      i++
    }
  }
  endPath()
  return list
}
