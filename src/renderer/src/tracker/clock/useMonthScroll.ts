import { computed, onBeforeUnmount, ref } from 'vue'
import { monthAt, MonthScroll, monthWeek, shiftMonth, WEEKS_SHOWN } from '@shared/tracker/monthScroll'
import { todayKey } from '../../lib/today'

/** The wheel's px a week: a mouse notch (100 px) — two weeks. */
const WHEEL_PX = 50
/** The wheel quiet this long is let go (ms). */
const SETTLE_MS = 120

/** The month calendar's endless scroll: the weeks to draw, their shift, the month in view; opens on today's month. */
export function useMonthScroll(rowPx: number) {
  const scroll = new MonthScroll(monthWeek(todayKey.value.slice(0, 7)), rowPx)
  const top = ref(scroll.top)
  let raf = 0
  let at = 0
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  function frame(now: number): void {
    scroll.step(Math.max(1, now - at))
    at = now
    top.value = scroll.top
    raf = scroll.moving ? requestAnimationFrame(frame) : 0
  }
  function run(): void {
    if (raf) return
    at = performance.now()
    raf = requestAnimationFrame(frame)
  }
  function goTo(week: number): void {
    clearTimeout(settleTimer)
    scroll.goTo(week)
    run()
  }
  function onWheel(e: WheelEvent): void {
    e.preventDefault()
    if (!e.deltaY) return
    scroll.by(e.deltaY / WHEEL_PX)
    run()
    clearTimeout(settleTimer)
    settleTimer = setTimeout(() => (scroll.settle(), run()), SETTLE_MS)
  }
  onBeforeUnmount(() => {
    cancelAnimationFrame(raf)
    clearTimeout(settleTimer)
  })

  const first = computed(() => Math.floor(top.value))
  /** The weeks in view and the one coming in. */
  const weeks = computed(() => Array.from({ length: WEEKS_SHOWN + 1 }, (_, i) => first.value + i))
  const shiftPx = computed(() => (first.value - top.value) * rowPx)
  const month = computed(() => monthAt(Math.round(top.value)))
  /** ‹ › — by a month from where the scroll is going (quick clicks add up). */
  const stepMonth = (dir: 1 | -1) => goTo(monthWeek(shiftMonth(monthAt(Math.round(scroll.target)), dir)))
  const goToday = () => goTo(monthWeek(todayKey.value.slice(0, 7)))
  /** The month in view is today's. */
  const todayMonth = computed(() => month.value === todayKey.value.slice(0, 7))
  return { first, weeks, shiftPx, month, todayMonth, onWheel, stepMonth, goToday }
}
