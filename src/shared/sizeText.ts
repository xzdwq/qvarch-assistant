const UNITS = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
/** A size for people: 0 Б, 1,5 КБ, 12 МБ, 3,4 ГБ. */
export function sizeText(n: number): string {
  let v = n
  let i = 0
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024
    i++
  }
  return `${i && v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} ${UNITS[i]}`
}
/** What is taken of a whole, in the whole's unit: `0,5 / 19 ГБ` — of one width while the whole is the same. */
export function usedOfText(used: number, total: number): string {
  const whole = sizeText(total)
  const [number, unit] = whole.split(' ')
  const v = used / 1024 ** UNITS.indexOf(unit)
  return `${(v < 9.95 ? v.toFixed(1).replace('.', ',') : String(Math.round(v))).padStart(Math.max(3, number.length))} / ${whole}`
}
