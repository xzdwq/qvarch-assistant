import { dayEventRefs, type DayEventsMessage } from '../../shared/noteEvents'
import type { Store } from '../store'

/** Edits of the days gathered this long, then each changed day's events sent once. */
const SETTLE_MS = 200

/**
 * The notebook follows the timeline: an event made, renamed, moved, re-kinded or deleted anywhere (the timeline,
 * the calendar, an event's card, Outlook) — the window gets that day's new events. A day edited without its events
 * changing (the activity, the calls) sends nothing.
 */
export class DayEventsWatch {
  private readonly changed = new Set<string>()
  private timer?: ReturnType<typeof setTimeout>
  /** What each day's events were when last sent (or first seen). */
  private readonly sent = new Map<string, string>()

  constructor(
    private readonly store: Store,
    private readonly send: (msg: DayEventsMessage) => void,
  ) {
    store.onDirty((day) => this.touch(day))
  }

  private touch(day: string): void {
    this.changed.add(day)
    this.timer ??= setTimeout(() => this.flush(), SETTLE_MS)
  }

  private flush(): void {
    this.timer = undefined
    const days = [...this.changed]
    this.changed.clear()
    for (const day of days) {
      const events = dayEventRefs(day, this.store.peek(day)?.entries ?? [])
      const sig = JSON.stringify(events)
      if (this.sent.get(day) === sig) continue
      this.sent.set(day, sig)
      this.send({ day, events })
    }
  }
}
