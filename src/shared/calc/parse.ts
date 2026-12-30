import { CalcError, constantOf, divided, factorial, functionOf, Num, PI } from './functions'
import type { Token, TokenKind } from './tokens'

/** An example's pieces read by the rules of arithmetic; counted only when asked (nothing in it is ever run as code). */

/** A part of an example. */
interface Part {
  value: () => Num
  /** «15%»: of what stands before + and −, else a hundredth. */
  percent?: true
}
export interface Parsed {
  value: () => Num
  /** There is something to count: a sign between two values, a function. */
  counts: boolean
}
/** The text is not an example (the reader's own — never leaves this file). */
class NotExample extends Error {}

const OF = new Set(['от', 'of'])
const MOD = new Set(['mod', 'остаток'])
/** Two values cancel out but for the last digits kept: nothing is left. */
const NOTHING = new Num('1e-38')
const sum = (a: Num, b: Num): Num => {
  const r = a.plus(b)
  return r.abs().lte(a.abs().times(NOTHING)) ? new Num(0) : r
}
const rest = (a: Num, b: Num): Num => {
  if (b.isZero()) throw new CalcError('на ноль делить нельзя')
  return a.mod(b)
}
/** What a sign between two values does, by how tight it holds them. */
const FACTORS: Readonly<Record<string, (a: Num, b: Num) => Num>> = { '*': (a, b) => a.times(b), '/': divided, '%': rest }

class Reader {
  private at = 0
  counts = false
  constructor(private readonly list: readonly Token[]) {}

  whole(): Part {
    const p = this.terms()
    if (this.at < this.list.length) throw new NotExample()
    return p
  }
  private get next(): Token | undefined {
    return this.list[this.at]
  }
  private isKind(kind: TokenKind): boolean {
    return this.next?.kind === kind
  }
  private isOp(...signs: string[]): boolean {
    return this.next?.kind === 'op' && signs.includes(this.next.text)
  }
  private isWord(words: ReadonlySet<string>): boolean {
    return this.next?.kind === 'name' && words.has(this.next.text)
  }
  private take(): Token {
    const t = this.list[this.at++]
    if (!t) throw new NotExample()
    return t
  }
  /** A value begins with this piece. */
  private begins(t: Token | undefined): boolean {
    return t?.kind === 'num' || t?.kind === 'open' || (t?.kind === 'name' && !!(functionOf(t.text) ?? constantOf(t.text)))
  }

  private terms(): Part {
    let left = this.factors()
    while (this.isOp('+', '-')) {
      const minus = this.take().text === '-'
      const a = left
      const b = this.factors()
      this.counts = true
      // (a per cent added to a per cent is added as it is; to a number — it is of that number)
      const ofLeft = b.percent && !a.percent
      left = {
        value: () => {
          const x = a.value()
          const y = ofLeft ? x.times(b.value()) : b.value()
          return sum(x, minus ? y.neg() : y)
        },
        ...(a.percent && b.percent ? { percent: true as const } : {}),
      }
    }
    return left
  }
  private factors(): Part {
    let left = this.signed()
    for (;;) {
      const a = left
      const run = this.factorRun(a)
      if (!run) return left
      const b = this.signed()
      left = { value: () => run(a.value(), b.value()) }
    }
  }
  /** The sign two factors stand with, taken (none — no more factors). */
  private factorRun(left: Part): ((a: Num, b: Num) => Num) | undefined {
    if (this.isOp(...Object.keys(FACTORS))) {
      this.counts = true
      return FACTORS[this.take().text]
    }
    if (this.isWord(MOD)) {
      this.take()
      this.counts = true
      return rest
    }
    if (this.isWord(OF)) {
      if (!left.percent) throw new NotExample()
      this.take()
      this.counts = true
      return FACTORS['*']
    }
    // «2(3+4)», «2pi» — but two numbers side by side are no example
    return this.begins(this.next) && this.next!.kind !== 'num' ? FACTORS['*'] : undefined
  }
  private signed(): Part {
    if (!this.isOp('+', '-')) return this.power()
    const minus = this.take().text === '-'
    const p = this.signed()
    return minus ? { ...p, value: () => p.value().neg() } : p
  }
  private power(): Part {
    const base = this.after()
    if (!this.isOp('^')) return base
    this.take()
    this.counts = true
    const to = this.signed()
    return { value: () => base.value().pow(to.value()) }
  }
  /** What stands after a value: «5!», «15%», «30°». */
  private after(): Part {
    let p = this.single()
    for (;;) {
      const inner = p
      if (this.isOp('!')) {
        this.counts = true
        p = { value: () => factorial(inner.value()) }
      } else if (this.isOp('°')) p = { value: () => inner.value().times(PI).div(180) }
      // («10 % 3» — the rest of the division)
      else if (this.isOp('%') && !this.begins(this.list[this.at + 1])) p = { value: () => inner.value().div(100), percent: true }
      else return p
      this.take()
    }
  }
  private single(): Part {
    const t = this.take()
    if (t.kind === 'num') {
      const n = new Num(t.text)
      return { value: () => n }
    }
    if (t.kind === 'open') {
      const p = this.terms()
      this.closed()
      return { value: p.value }
    }
    if (t.kind !== 'name') throw new NotExample()
    const constant = constantOf(t.text)
    return constant ? { value: () => constant } : this.called(t.text)
  }
  private closed(): void {
    if (this.take().kind !== 'close') throw new NotExample()
  }
  private called(name: string): Part {
    const f = functionOf(name)
    if (!f) throw new NotExample()
    if (this.next?.kind === 'name' && this.next.text === 'из') this.take()
    const given: Part[] = []
    if (this.isKind('open')) {
      this.take()
      given.push(this.terms())
      while (this.isKind('sep')) {
        this.take()
        given.push(this.terms())
      }
      this.closed()
      this.counts = true
    } else {
      given.push(this.power())
      if (!f.word) this.counts = true
    }
    if (given.length < f.takes[0] || given.length > f.takes[1]) throw new NotExample()
    return { value: () => f.run(...given.map((p) => p.value())) }
  }
}

/** An example read; the pieces do not make one — none. */
export function parsed(list: readonly Token[]): Parsed | undefined {
  const reader = new Reader(list)
  try {
    const { value } = reader.whole()
    return { value, counts: reader.counts }
  } catch (e) {
    if (e instanceof NotExample) return undefined
    throw e
  }
}
