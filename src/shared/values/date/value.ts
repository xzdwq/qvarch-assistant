import type { ValueType } from '../value'

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/
const RU = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/
/** A day, YYYY-MM-DD. */
export const value: ValueType = {
  title: 'день',
  example: '2026-12-31',
  read: (t) => {
    const s = t.trim()
    const ru = RU.exec(s)
    const day = ru ? `${ru[3]}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}` : s
    if (!ISO.test(day)) return undefined
    // (the 30th of February is moved by Date: not the day written)
    const at = new Date(`${day}T00:00:00Z`)
    return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) ? day : undefined
  },
  show: (v) => String(v).split('-').reverse().join('.'),
}
