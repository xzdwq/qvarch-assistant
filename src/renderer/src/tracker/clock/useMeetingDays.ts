import { computed, onBeforeUnmount, type Ref } from 'vue'
import { dayKey } from '@shared/tracker/calendarDays'
import { meetingDots, weekDays } from '@shared/tracker/monthScroll'
import { useRange } from '../../lib/useRange'

/** Weeks loaded at once: the scroll asks for more only when it comes to another chunk. */
const CHUNK = 12
/** The days read again after a change elsewhere (an Outlook sync) — not more often than this (ms). */
const REFRESH_MS = 5000

/** How many meeting marks each day around the shown weeks has (a day without meetings — none). */
export function useMeetingDays(week: Ref<number>) {
  const chunk = computed(() => Math.floor(week.value / CHUNK))
  const from = computed(() => dayKey(weekDays((chunk.value - 1) * CHUNK)[0]))
  const to = computed(() => dayKey(weekDays((chunk.value + 2) * CHUNK)[6]))
  const { days, reload } = useRange(from, to)
  let rev: number | undefined
  let readAt = Date.now()
  const off = window.qa.onDayState((msg) => {
    if (msg.daysRev === rev || (rev !== undefined && Date.now() - readAt < REFRESH_MS)) return
    // (the first message only tells the revision the days were just read at)
    const known = rev !== undefined
    rev = msg.daysRev
    readAt = Date.now()
    if (known) void reload()
  })
  onBeforeUnmount(off)
  return computed(() => new Map(days.value.map((d) => [d.day, meetingDots(d.entries)])))
}
