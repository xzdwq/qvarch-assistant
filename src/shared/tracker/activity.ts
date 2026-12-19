import { dayKey } from '../timeline'
import type { DayData, Ms } from '../types'

/**
 * What the person did through the day, for the AI filling the day's blocks: sites opened, notes edited, blocks run,
 * terminal commands, meetings, the AI's turns. Titles only — never page contents, command output or note text.
 */
export const ACTIVITY_SOURCES = ['site', 'note', 'run', 'terminal', 'call', 'agent'] as const
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number]
/** The sources this computer writes down as they happen (the rest are read from where they already are). */
export const LOGGED_SOURCES = ['note', 'run', 'terminal', 'agent'] as const satisfies ReadonlyArray<ActivitySource>
export type LoggedSource = (typeof LOGGED_SOURCES)[number]
/** Written down by default: all but the terminal (a command line may carry a password or a token). */
export const DEFAULT_ACTIVITY_LOG: Record<LoggedSource, boolean> = { note: true, run: true, terminal: false, agent: true }
/** How the sources are named (settings, the AI's day). */
export const ACTIVITY_SOURCE_LABEL: Record<ActivitySource, string> = { site: 'Сайты', note: 'Заметки', run: 'Запуски', terminal: 'Терминал', call: 'Встречи', agent: 'ИИ' }

export interface ActivityEvent {
  at: Ms
  source: ActivitySource
  title: string
  /** What it points at: an address, a note's path. */
  ref?: string
}

/** The log keeps this many days. */
export const ACTIVITY_KEEP_DAYS = 30
/** At most this many lines an hour (the rest counted). */
export const ACTIVITY_HOUR_MAX = 12

export interface ActivityLine {
  source: ActivitySource
  title: string
  ref?: string
  count: number
}
export interface ActivityHour {
  hour: number
  items: ActivityLine[]
  /** Lines beyond the limit. */
  more: number
}

const same = (a: ActivityLine, e: ActivityEvent) => a.source === e.source && a.title === e.title && a.ref === e.ref

/** A day's events by hour, in time order: the same in a row — one line with a count; at most ACTIVITY_HOUR_MAX a hour. */
export function activityByHour(events: readonly ActivityEvent[], day: string): ActivityHour[] {
  const hours = new Map<number, ActivityLine[]>()
  for (const e of [...events].filter((x) => dayKey(x.at) === day).sort((a, b) => a.at - b.at)) {
    const h = new Date(e.at).getHours()
    const lines = hours.get(h) ?? []
    const last = lines[lines.length - 1]
    if (last && same(last, e)) last.count++
    else lines.push({ source: e.source, title: e.title, ...(e.ref ? { ref: e.ref } : {}), count: 1 })
    hours.set(h, lines)
  }
  return [...hours]
    .sort((a, b) => a[0] - b[0])
    .map(([hour, lines]) => ({ hour, items: lines.slice(0, ACTIVITY_HOUR_MAX), more: Math.max(0, lines.length - ACTIVITY_HOUR_MAX) }))
}

/** The hours with any input (keys, mouse, window switches) by the day's pulse. */
export function pulseByHour(pulse: NonNullable<DayData['pulse']>): number[] {
  const hours = new Set<number>()
  for (const [minute, keys, mouse, switches] of pulse) if (keys + mouse + switches > 0) hours.add(Math.floor(minute / 60))
  return [...hours].sort((a, b) => a - b)
}
