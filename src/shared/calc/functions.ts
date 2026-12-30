import { Decimal } from 'decimal.js'

/** The numbers the calculator counts in: exact decimals, with digits to spare over what is shown. */
const PRECISION = 40
export const Num = Decimal.clone({ precision: PRECISION, maxE: 10_000, minE: -10_000 })
/** Before each count: an error inside decimal.js leaves its precision raised — all after it would take seconds. */
export const freshNum = (): unknown => Num.set({ precision: PRECISION })
export type Num = Decimal

/** Why an example has no answer, in words for the person. */
export class CalcError extends Error {}

export const PI = Num.acos(-1)
/** Digits after the point the functions of an angle are right to: sin(π) is 0. */
const ANGLE_DP = 30
/** An angle past the digits kept: where on the circle it is cannot be known. */
const ANGLE_MAX = new Num('1e30')
function turned(by: 'sin' | 'cos', n: Num): Num {
  if (n.abs().gt(ANGLE_MAX)) throw new CalcError('слишком большой угол')
  return n[by]().toDecimalPlaces(ANGLE_DP)
}
export function divided(a: Num, b: Num): Num {
  if (b.isZero()) throw new CalcError('на ноль делить нельзя')
  return a.div(b)
}

const FACTORIAL_MAX = 1000
export function factorial(n: Num): Num {
  if (!n.isInteger() || n.isNegative()) throw new CalcError('факториал — только целого числа от нуля')
  if (n.gt(FACTORIAL_MAX)) throw new CalcError(`факториал — не больше чем от ${FACTORIAL_MAX}`)
  let r = new Num(1)
  for (let i = 2; n.gte(i); i++) r = r.times(i)
  return r
}
const DP_MAX = 30
function roundTo(n: Num, digits?: Num): Num {
  const dp = digits?.toNumber() ?? 0
  if (!Number.isInteger(dp) || dp < 0 || dp > DP_MAX) throw new CalcError(`знаков после запятой — от 0 до ${DP_MAX}`)
  return n.toDecimalPlaces(dp, Num.ROUND_HALF_UP)
}

export interface CalcFunction {
  names: readonly string[]
  /** How many values it takes: at least, at most. */
  takes: readonly [number, number]
  run: (...n: Num[]) => Num
  /** An ordinary word too («log 5» is looked for): it is an example only with brackets. */
  word?: true
}
export const FUNCTIONS: readonly CalcFunction[] = [
  { names: ['корень', 'sqrt', '√'], takes: [1, 1], run: (n) => n.sqrt() },
  { names: ['cbrt'], takes: [1, 1], run: (n) => n.cbrt() },
  { names: ['sin'], takes: [1, 1], run: (n) => turned('sin', n) },
  { names: ['cos'], takes: [1, 1], run: (n) => turned('cos', n) },
  { names: ['tan', 'tg'], takes: [1, 1], run: (n) => divided(turned('sin', n), turned('cos', n)) },
  { names: ['ctg', 'cot'], takes: [1, 1], run: (n) => divided(turned('cos', n), turned('sin', n)) },
  { names: ['asin', 'arcsin'], takes: [1, 1], run: (n) => n.asin() },
  { names: ['acos', 'arccos'], takes: [1, 1], run: (n) => n.acos() },
  { names: ['atan', 'arctan', 'arctg'], takes: [1, 1], run: (n) => n.atan() },
  { names: ['ln'], takes: [1, 1], run: (n) => n.ln() },
  { names: ['lg', 'log10'], takes: [1, 1], run: (n) => n.log(10) },
  { names: ['log2'], takes: [1, 1], run: (n) => n.log(2) },
  { names: ['log'], takes: [1, 2], run: (n, base) => n.log(base ?? 10), word: true },
  { names: ['exp'], takes: [1, 1], run: (n) => n.exp(), word: true },
  { names: ['abs', 'модуль'], takes: [1, 1], run: (n) => n.abs(), word: true },
  { names: ['округлить', 'round'], takes: [1, 2], run: roundTo, word: true },
  { names: ['floor'], takes: [1, 1], run: (n) => n.floor(), word: true },
  { names: ['ceil'], takes: [1, 1], run: (n) => n.ceil(), word: true },
  { names: ['min', 'мин'], takes: [2, 100], run: (...n) => Num.min(...n), word: true },
  { names: ['max', 'макс'], takes: [2, 100], run: (...n) => Num.max(...n), word: true },
]
const BY_NAME = new Map(FUNCTIONS.flatMap((f) => f.names.map((n) => [n, f] as const)))
export const functionOf = (name: string): CalcFunction | undefined => BY_NAME.get(name)

const CONSTANTS = new Map<string, Num>([['pi', PI], ['пи', PI], ['π', PI], ['e', Num.exp(1)]])
export const constantOf = (name: string): Num | undefined => CONSTANTS.get(name)
