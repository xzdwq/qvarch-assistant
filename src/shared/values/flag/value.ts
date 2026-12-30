import type { ValueType } from '../value'

const YES = ['да', 'вкл', 'включить', 'on', 'true', 'yes']
const NO = ['нет', 'выкл', 'выключить', 'off', 'false', 'no']
export const value: ValueType = {
  title: 'да или нет',
  example: 'да',
  read: (t) => {
    const w = t.trim().toLowerCase()
    return YES.includes(w) ? true : NO.includes(w) ? false : undefined
  },
  show: (v) => (v ? 'да' : 'нет'),
}
