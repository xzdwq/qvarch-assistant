/**
 * A locator as `page_look` writes it (Playwright's code: `page.getByRole('button', { name: 'Сохранить' })`, chains of
 * `.filter({ has })`, `.nth(i)`, `.locator(css)`), taken apart into steps a page can follow by itself — no Playwright
 * needed for a click. Plain words — a text to find.
 */
export type LocatorStep =
  | { by: 'role'; role: string; name?: string; exact?: true }
  | { by: 'text'; text: string; exact?: true }
  | { by: 'label'; text: string; exact?: true }
  | { by: 'placeholder'; text: string }
  | { by: 'testid'; id: string }
  | { by: 'testid'; re: string }
  | { by: 'css'; css: string }
  | { by: 'nth'; n: number }
  | { by: 'has'; inner: LocatorStep[] }
  | { by: 'hasText'; text: string }

type Value = string | number | boolean | { re: string } | { [k: string]: Value } | { steps: LocatorStep[] }

class Reader {
  i = 0
  constructor(readonly s: string) {}
  fail(what: string): never {
    throw new Error(`Не разобрать локатор (${what}, позиция ${this.i}): ${this.s}`)
  }
  space(): void {
    while (/\s/.test(this.s[this.i] ?? '')) this.i++
  }
  peek(): string {
    this.space()
    return this.s[this.i] ?? ''
  }
  eat(ch: string): void {
    if (this.peek() !== ch) this.fail(`ждали «${ch}»`)
    this.i++
  }
  word(): string {
    this.space()
    const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i))
    if (!m) this.fail('ждали имя')
    this.i += m[0].length
    return m[0]
  }
  string(): string {
    const q = this.peek()
    this.i++
    let out = ''
    for (;;) {
      const ch = this.s[this.i++]
      if (ch === undefined) this.fail('строка не закрыта')
      if (ch === q) return out
      if (ch === '\\') {
        const next = this.s[this.i++]
        out += next === 'n' ? '\n' : next === 't' ? '\t' : (next ?? '')
      } else out += ch
    }
  }
  regex(): { re: string } {
    this.i++
    let out = ''
    for (;;) {
      const ch = this.s[this.i++]
      if (ch === undefined) this.fail('выражение не закрыто')
      if (ch === '/') break
      out += ch
      if (ch === '\\') out += this.s[this.i++] ?? ''
    }
    while (/[a-z]/.test(this.s[this.i] ?? '')) this.i++
    return { re: out }
  }
  value(): Value {
    const ch = this.peek()
    if (ch === "'" || ch === '"' || ch === '`') return this.string()
    if (ch === '/') return this.regex()
    if (ch === '{') return this.object()
    if (/[-\d]/.test(ch)) {
      const m = /^-?\d+/.exec(this.s.slice(this.i))
      if (!m) this.fail('ждали число')
      this.i += m[0].length
      return Number(m[0])
    }
    const w = this.word()
    if (w === 'true' || w === 'false') return w === 'true'
    return { steps: this.chain() }
  }
  object(): { [k: string]: Value } {
    this.eat('{')
    const o: { [k: string]: Value } = {}
    while (this.peek() !== '}') {
      const k = this.peek() === "'" || this.peek() === '"' ? this.string() : this.word()
      this.eat(':')
      o[k] = this.value()
      if (this.peek() === ',') this.i++
    }
    this.eat('}')
    return o
  }
  args(): Value[] {
    this.eat('(')
    const out: Value[] = []
    while (this.peek() !== ')') {
      if (!this.peek()) this.fail('скобка не закрыта')
      out.push(this.value())
      if (this.peek() === ',') this.i++
    }
    this.eat(')')
    return out
  }
  /** `.method(args)` after a name: the steps they make. */
  chain(): LocatorStep[] {
    const steps: LocatorStep[] = []
    while (this.peek() === '.') {
      this.i++
      const name = this.word()
      steps.push(...stepsOf(name, this.args(), this))
    }
    return steps
  }
}

const text = (v: Value | undefined, r: Reader): string => (typeof v === 'string' ? v : r.fail('ждали строку'))
const opts = (v: Value | undefined): { [k: string]: Value } => (v && typeof v === 'object' && !('re' in v) && !('steps' in v) ? (v as { [k: string]: Value }) : {})
const exact = (o: { [k: string]: Value }): { exact?: true } => (o.exact === true ? { exact: true } : {})

/** What each method of a locator means (an unknown one — said). */
function stepsOf(name: string, a: Value[], r: Reader): LocatorStep[] {
  switch (name) {
    case 'getByRole': {
      const o = opts(a[1])
      return [{ by: 'role', role: text(a[0], r), ...(typeof o.name === 'string' ? { name: o.name } : {}), ...exact(o) }]
    }
    case 'getByText':
      return [{ by: 'text', text: text(a[0], r), ...exact(opts(a[1])) }]
    case 'getByLabel':
      return [{ by: 'label', text: text(a[0], r), ...exact(opts(a[1])) }]
    case 'getByPlaceholder':
      return [{ by: 'placeholder', text: text(a[0], r) }]
    case 'getByTestId': {
      const v = a[0]
      if (v && typeof v === 'object' && 're' in v) return [{ by: 'testid', re: (v as { re: string }).re }]
      return [{ by: 'testid', id: text(v, r) }]
    }
    case 'locator': {
      const o = opts(a[1])
      return [{ by: 'css', css: text(a[0], r) }, ...(typeof o.hasText === 'string' ? [{ by: 'hasText' as const, text: o.hasText }] : [])]
    }
    case 'filter': {
      const o = opts(a[0])
      const has = o.has
      return [
        ...(has && typeof has === 'object' && 'steps' in has ? [{ by: 'has' as const, inner: (has as { steps: LocatorStep[] }).steps }] : []),
        ...(typeof o.hasText === 'string' ? [{ by: 'hasText' as const, text: o.hasText }] : []),
      ]
    }
    case 'nth':
      return [{ by: 'nth', n: typeof a[0] === 'number' ? a[0] : r.fail('ждали число') }]
    case 'first':
      return [{ by: 'nth', n: 0 }]
    case 'last':
      return [{ by: 'nth', n: -1 }]
    default:
      return r.fail(`нет метода ${name}`)
  }
}

/** A locator's steps (plain words — a text to find). */
export function parseLocator(s: string): LocatorStep[] {
  const src = s.trim()
  if (!/^[A-Za-z_$][\w$]*\s*\./.test(src)) return [{ by: 'text', text: src }]
  const r = new Reader(src)
  r.word()
  const steps = r.chain()
  if (r.peek()) r.fail('лишнее в конце')
  if (!steps.length) r.fail('пусто')
  return steps
}
