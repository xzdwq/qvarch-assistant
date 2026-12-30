import { sameData } from './sameData'

/** A settings form open while the settings change elsewhere (from the search, by the AI, in another window). */

type Plain = Record<string, unknown>
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The form with what changed outside: what the person has not touched follows, what they have — stays theirs (a list — as a whole). */
export function followed<T>(mine: T, was: T, now: T): T {
  if (sameData(mine, was)) return now
  if (!isPlain(mine) || !isPlain(was) || !isPlain(now)) return mine
  return Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(now)])].map((k) => [k, followed(mine[k], was[k], now[k])])) as T
}
/** Only what of a patch differs from what the settings had: the rest is not written over. */
export function changedOnly<T extends object>(patch: T, was: object): Partial<T> {
  const before = was as Plain
  return Object.fromEntries(
    Object.entries(patch).flatMap(([k, v]) => {
      if (sameData(v, before[k])) return []
      return [[k, isPlain(v) && isPlain(before[k]) ? changedOnly(v, before[k]) : v]]
    }),
  ) as Partial<T>
}
