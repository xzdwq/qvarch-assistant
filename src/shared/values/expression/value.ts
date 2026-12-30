import { answerLine, answerText, isExample, readExample } from '../../calc/calc'
import type { ValueType } from '../value'

/** An example to be counted; shown with its answer. */
export const value: ValueType = {
  title: 'пример для калькулятора',
  example: '15% от 2000',
  read: (t) => readExample(t)?.text,
  show: (v) => answerLine(String(v)),
  whole: isExample,
  goesOn: (v) => answerText(String(v)),
}
