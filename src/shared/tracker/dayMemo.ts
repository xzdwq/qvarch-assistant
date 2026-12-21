/**
 * What is worked out of one day, kept per day until that day changes (`drop`). A live day (today: its blocks still
 * run, its planned ones are cut at the moment) is worked out every time and never kept.
 */
export class DayMemo<T> {
  private kept = new Map<string, T>()

  constructor(private readonly compute: (day: string) => T) {}

  get(day: string, live = false): T {
    if (live) return this.compute(day)
    if (this.kept.has(day)) return this.kept.get(day) as T
    const v = this.compute(day)
    this.kept.set(day, v)
    return v
  }
  /** The day changed: worked out again next time. */
  drop(day: string): void {
    this.kept.delete(day)
  }
}
