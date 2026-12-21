/** Times and durations in words people read: a clock «09:05», a run's «820 мс» / «1.5 с», a span «1 ч 30 мин». */

/** A number of two digits at least: 5 → «05». */
export const pad2 = (n: number): string => String(n).padStart(2, '0')

/** A moment's local time of day: «09:05», with seconds — «09:05:07». */
export function clockText(t: number, opts: { seconds?: boolean } = {}): string {
  const d = new Date(t)
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  return opts.seconds ? `${hm}:${pad2(d.getSeconds())}` : hm
}

/** Seconds as a recording's clock: 75 → «1:15». */
export const minSecText = (s: number): string => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`

/** A moment as a date and a time: «18.10.2026, 15:30». */
export const momentText = (t: number): string => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export interface DurationStyle {
  /** Digits after the point of the seconds (1 — «1.5 с»). */
  places?: number
  /** A minute and longer as «2 мин 5 с». */
  minutes?: boolean
}
/** A run's duration as people read it: «820 мс», «1.5 с» (none — ''). */
export function durationText(ms: number | undefined, style: DurationStyle = {}): string {
  if (ms === undefined) return ''
  if (ms < 1000) return `${Math.round(ms)} мс`
  if (style.minutes && ms >= 60_000) return `${Math.floor(ms / 60_000)} мин ${Math.round((ms % 60_000) / 1000)} с`
  return `${(ms / 1000).toFixed(style.places ?? 1)} с`
}
