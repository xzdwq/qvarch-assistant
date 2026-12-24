import { clockText, momentText } from '../timeText'

/** When the person last worked on a session's server: from the sign-in to the closing of the last thing open there (not known — none). */
export interface LastUse {
  from: number
  to?: number
}
/** A kept one as read from the disk (anything else — none). */
export function cleanLastUse(v: unknown): LastUse | undefined {
  const { from, to } = (v ?? {}) as Partial<Record<keyof LastUse, unknown>>
  if (typeof from !== 'number' || !Number.isFinite(from)) return undefined
  return typeof to === 'number' && Number.isFinite(to) ? { from, to } : { from }
}

/** Days between two moments' local dates (a day of 23 or 25 hours counts as one). */
const daysBefore = (t: number, now: number) => Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86_400_000)

/** Shortly, for a list: today — «14:20», yesterday — «вчера 18:05», this year — «12 дек», earlier — «12 дек 2025». */
export function lastUseText(u: LastUse, now: number): string {
  const t = u.to ?? u.from
  const days = daysBefore(t, now)
  if (days === 0) return clockText(t)
  if (days === 1) return `вчера ${clockText(t)}`
  const d = new Date(t)
  const day = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')
  return d.getFullYear() === new Date(now).getFullYear() ? day : `${day} ${d.getFullYear()}`
}
/** In full, for a hint (`active` — it goes on now). */
export function lastUseHint(u: LastUse, active = false): string {
  const from = `Подключение: ${momentText(u.from)}`
  if (active) return `${from}\nСейчас активна`
  return u.to === undefined ? from : `${from}\nОкончание: ${momentText(u.to)}`
}
