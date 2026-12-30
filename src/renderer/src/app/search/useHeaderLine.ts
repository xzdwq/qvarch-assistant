import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { LINE, lineCrowded, lineWidth } from '@shared/search/line'

/** The empty stretches the window is moved by: what is over their least width is free. */
const FILL = '.dragfill'
const FILL_MIN = 12

/**
 * The header's columns: the search line in the middle of the window, as wide as it needs, the first to shrink when the
 * header has no room. Opened where there is too little of it, it takes the sections' room — never the window's buttons'.
 */
export function useHeaderLine(header: Ref<HTMLElement | undefined>) {
  const open = ref(false)
  /** How wide what is typed is, px. */
  const text = ref(0)
  /** The room the line may have, and what the rest of the header needs. */
  const room = ref(Infinity)
  let rest = 0

  function measure(): void {
    const el = header.value
    if (!el) return
    const line = el.querySelector('.search-line')?.getBoundingClientRect().width ?? 0
    const free = [...el.querySelectorAll(FILL)].reduce((sum, f) => sum + Math.max(0, f.getBoundingClientRect().width - FILL_MIN), 0)
    room.value = line + free
    rest = el.clientWidth - room.value
  }
  // (measured as it opens, still closed on screen: the sections stand whole then)
  watch(open, (on) => on && measure(), { flush: 'sync' })
  const ro = new ResizeObserver(() => open.value && header.value && (room.value = header.value.clientWidth - rest))
  onMounted(() => header.value && ro.observe(header.value))
  onBeforeUnmount(() => ro.disconnect())

  const crowded = computed(() => open.value && lineCrowded(room.value))
  const columns = computed(() => {
    const width = lineWidth({ open: open.value, text: text.value })
    return crowded.value
      ? `minmax(0, 1fr) minmax(${LINE.least}px, ${Math.max(LINE.least, Math.min(width, text.value + LINE.around))}px) minmax(max-content, 1fr)`
      : `minmax(max-content, 1fr) minmax(28px, ${width}px) minmax(max-content, 1fr)`
  })
  return { open, text, columns, crowded }
}
