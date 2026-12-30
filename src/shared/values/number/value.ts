import type { ValueType } from '../value'

export const value: ValueType = {
  title: 'число',
  example: '12',
  read: (t) => {
    const n = Number(t.trim().replace(',', '.'))
    return t.trim() && Number.isFinite(n) ? n : undefined
  },
}
