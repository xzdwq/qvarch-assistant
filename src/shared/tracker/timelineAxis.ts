import { formatHM, HOUR } from '../timeline'
import type { Ms } from '../types'

/** A labelled moment on the axis: the official start / end, lunch. */
export interface AxisMark {
  t: Ms
  text: string
  cls: string
}

/** What the time axis draws: labelled ticks, schedule marks, unlabeled divisions, all tick positions. */
export interface TimelineAxis {
  step: number
  list: Ms[]
  marks: AxisMark[]
  minor: Ms[]
  all: Ms[]
}

export interface DaySchedule {
  work?: [Ms, Ms]
  lunch?: [Ms, Ms]
}

/** Unlabeled divisions between tick labels: quarters for hour+ steps, halves otherwise. */
export function minorTicks(from: Ms, to: Ms, step: number, labelled: Ms[]): Ms[] {
  const sub = step >= HOUR ? step / 4 : step / 2
  const minor: Ms[] = []
  for (let t = Math.ceil(from / sub) * sub; t <= to; t += sub) if (!labelled.includes(t)) minor.push(t)
  return minor
}

/** The schedule's labels: work start and end, lunch at its middle. */
export function scheduleMarks(schedule: DaySchedule): AxisMark[] {
  const marks: AxisMark[] = []
  const w = schedule.work
  const l = schedule.lunch
  if (w) marks.push({ t: w[0], text: `Начало ${formatHM(w[0])}`, cls: 'sch' }, { t: w[1], text: `Конец ${formatHM(w[1])}`, cls: 'sch' })
  if (l) marks.push({ t: (l[0] + l[1]) / 2, text: `Обед ${formatHM(l[0])}–${formatHM(l[1])}`, cls: 'lunch' })
  return marks
}

/** Pixel offset of a moment on a track `widthPx` wide showing [from, to]. */
function pxOf(t: Ms, from: Ms, to: Ms, widthPx: number): number {
  const pct = ((t - from) / (to - from || 1)) * 100
  return (pct / 100) * widthPx
}

/**
 * How wide the axis' labels are drawn (11px monospace, px): one character, the side padding of a tick, a schedule
 * chip and the «now» chip, and the least room kept between two labels.
 */
const AXIS_LABEL = { charPx: 6.8, pad: { tick: 0, mark: 6, now: 8 }, gap: 6 } as const

/** The «now» chip's text. */
export const nowLabel = (now: Ms) => `Сейчас ${formatHM(now)}`

/** A label centred on its moment: from where to where it reaches on the axis (px). */
interface LabelSpan {
  at: number
  half: number
}
const spanOf = (at: number, text: string, pad: number): LabelSpan => ({ at, half: (text.length * AXIS_LABEL.charPx) / 2 + pad })
const overlap = (a: LabelSpan, b: LabelSpan) => Math.abs(a.at - b.at) < a.half + b.half + AXIS_LABEL.gap

/**
 * Ticks + official schedule marks: "now" wins over the marks, "now" and the marks win over the ticks — a label
 * that would touch a winner's (by both labels' widths) is dropped.
 */
export function timelineAxis(o: { ticks: { step: number; list: Ms[] }; from: Ms; to: Ms; widthPx: number; now?: Ms; schedule: DaySchedule }): TimelineAxis {
  const { from, to, widthPx } = o
  const px = (t: Ms) => pxOf(t, from, to, widthPx)
  const now = o.now ? spanOf(px(o.now), nowLabel(o.now), AXIS_LABEL.pad.now) : undefined
  const marks = scheduleMarks(o.schedule).filter((m) => m.t >= from && m.t <= to && !(now && overlap(now, spanOf(px(m.t), m.text, AXIS_LABEL.pad.mark))))
  const taken = [...(now ? [now] : []), ...marks.map((m) => spanOf(px(m.t), m.text, AXIS_LABEL.pad.mark))]
  const all = o.ticks.list
  return {
    step: o.ticks.step,
    list: all.filter((t) => !taken.some((w) => overlap(w, spanOf(px(t), formatHM(t), AXIS_LABEL.pad.tick)))),
    marks,
    minor: minorTicks(from, to, o.ticks.step, all),
    all,
  }
}
