/** A size for people: 0 Б, 1,5 КБ, 12 МБ, 3,4 ГБ. */
export function sizeText(n: number): string {
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${i && v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} ${units[i]}`
}
