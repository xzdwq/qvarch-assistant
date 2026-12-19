import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/** Whether an element is narrower than `px` now (followed as it resizes; not measured yet — wide). */
export function useNarrow(el: Ref<HTMLElement | undefined>, px: number): Ref<boolean> {
  const narrow = ref(false)
  const ro = new ResizeObserver(([e]) => (narrow.value = !!e && e.contentRect.width > 0 && e.contentRect.width < px))
  watch(
    el,
    (now, was) => {
      if (was) ro.unobserve(was)
      if (now) ro.observe(now)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => ro.disconnect())
  return narrow
}
