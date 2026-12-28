import type { Entry } from '../types'
import { WheelGlide } from '../wheelGlide'
import { isMeeting } from '../work'
import { dayKey, dayNum } from './calendarDays'

/**
 * The month calendar as an endless strip of weeks (Monday first) scrolled by the wheel: week N — its days, the month
 * a window of weeks shows, the scroll itself. Days are day numbers (calendarDays).
 */

/** Weeks in view: enough for any month. */
export const WEEKS_SHOWN = 6
/** No more marks than this under a day, however many meetings it has. */
export const MAX_DOTS = 3

/** The week a day is in (week 1 starts on Monday 1970-01-05). */
export const weekOf = (n: number): number => Math.floor((n + 3) / 7)
/** A week's days, from Monday. */
export const weekDays = (week: number): number[] => Array.from({ length: 7 }, (_, i) => week * 7 - 3 + i)
/** The week with a month's 1st ('2026-12'). */
export const monthWeek = (month: string): number => weekOf(dayNum(`${month}-01`))
/** The month ('2026-12') the window starting at a week is of: the one in its middle. */
export const monthAt = (week: number): string => dayKey(weekDays(week + 2)[3]).slice(0, 7)
/** The month `delta` months away. */
export function shiftMonth(month: string, delta: number): string {
  const at = +month.slice(0, 4) * 12 + +month.slice(5, 7) - 1 + delta
  return `${String(Math.floor(at / 12)).padStart(4, '0')}-${String((at % 12) + 1).padStart(2, '0')}`
}

/** The marks under a day: one a meeting, up to MAX_DOTS. */
export const meetingDots = (entries: Entry[]): number => Math.min(MAX_DOTS, entries.filter(isMeeting).length)

/** A jump further than this many weeks starts this close to its end (no years of weeks run through). */
const MAX_RUN = 12

/** The strip's scroll: glides after the wheel, stops on a whole week. Places are in weeks, the glide — in px. */
export class MonthScroll {
  private readonly glide = new WheelGlide()
  constructor(
    /** The week at the top now (a fraction while it moves). */
    public top: number,
    private readonly rowPx: number,
  ) {}
  /** Where it is going. */
  get target(): number {
    return this.top + this.glide.left / this.rowPx
  }
  get moving(): boolean {
    return this.glide.left !== 0
  }
  by(weeks: number): void {
    this.glide.add(weeks * this.rowPx)
  }
  goTo(week: number): void {
    const way = week - this.top
    if (Math.abs(way) > MAX_RUN) this.top = week - Math.sign(way) * MAX_RUN
    this.glide.left = (week - this.top) * this.rowPx
  }
  /** The wheel is let go: on to the nearest whole week. */
  settle(): void {
    this.goTo(Math.round(this.target))
  }
  /** A frame `ms` long. */
  step(ms: number): void {
    this.top += this.glide.step(ms) / this.rowPx
    // (stopped on a week: no fraction left by the arithmetic)
    if (!this.moving && Math.abs(this.top - Math.round(this.top)) < 1e-6) this.top = Math.round(this.top)
  }
}
