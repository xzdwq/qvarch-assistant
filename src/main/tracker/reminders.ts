import { Notification } from 'electron'
import { nextRemindAt, remindAt, type Remind } from '../../shared/repeat'
import { dayKey } from '../../shared/timeline'
import { clockText } from '../../shared/timeText'
import { contentsOf, type AppContext } from '../app/appContext'
import { emit } from '../ipc/router'

/**
 * Reminders: a notification when a block's or a note's time comes (once — marked fired; one older than half a day,
 * the app having been off, is only marked). The days of the last two days and later are looked at — each read once,
 * its earliest reminder kept until the day changes (a long series is hundreds of days ahead).
 */
export class Reminders {
  /** Each day's earliest reminder not shown yet (undefined — none); a changed day is read anew. */
  private readonly next = new Map<string, number | undefined>()

  constructor(private readonly app: AppContext) {
    app.store.onDirty((day) => this.next.delete(day))
  }

  /** What is due now — shown (called every few seconds; after a sleep — whatever came due meanwhile). */
  check(): void {
    const { store } = this.app
    const now = Date.now()
    const from = dayKey(now - 2 * 86_400_000)
    for (const dk of store.listDays()) {
      if (dk < from) continue
      if (!this.next.has(dk)) {
        const d = store.peek(dk)
        this.next.set(dk, d && nextRemindAt(d))
      }
      const at = this.next.get(dk)
      if (at !== undefined && at <= now) this.showDue(dk, now)
    }
  }

  private showDue(dk: string, now: number): void {
    const { app } = this
    const d = app.store.day(dk)
    const fire = (x: { remind?: Remind }, start: number, title: string, open: { entryId?: string }) => {
      const at = remindAt(x.remind, start)
      if (at === undefined || x.remind?.fired || at > now) return
      x.remind = { ...x.remind, fired: true }
      if (now - at > 12 * 3_600_000) return
      const head = `Напоминание · ${clockText(start)}`
      // the island shows it too (until seen), whatever the system's notifications
      emit(contentsOf(app.windows.island?.win), 'onIslandNotice', { id: `${dk}:${open.entryId ?? title}:${at}`, title: head, text: title || 'Событие', at: now, day: dk, ...open })
      if (!Notification.isSupported()) return
      const n = new Notification({ title: head, body: title || 'Событие' })
      n.on('click', () => app.windows.showMain({ day: dk, ...open }))
      n.show()
    }
    for (const e of d.entries) fire(e, e.start, e.label, { entryId: e.id })
    for (const n of d.notes) fire(n, n.at, (n.text || n.transcript || 'Заметка').split('\n')[0].slice(0, 120), {})
    app.store.markDirty(dk)
  }
}
