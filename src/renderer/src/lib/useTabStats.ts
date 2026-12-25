import { onBeforeUnmount, ref, watch } from 'vue'
import type { TabStats } from '@shared/browser/tabStats'
import { bLayout, tabs } from './browser'
import { isShown } from './views'

/** How often the shown tab is asked while the Браузер is open, ms. */
const EVERY_MS = 2000

/**
 * The tab shown in the Браузер at a glance, for the status line: asked every couple of seconds while the section is
 * open (nothing asked otherwise); none — no page there (the start page, asleep).
 */
export function useTabStats() {
  const stats = ref<TabStats & { id: string }>()
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  const curTab = () => bLayout.panes[bLayout.cur]?.active
  async function ask(): Promise<void> {
    now.value = Date.now()
    const id = curTab()
    const t = id ? tabs.value.find((x) => x.id === id) : undefined
    if (!id || !t || !/^https?:/i.test(t.url)) return void (stats.value = undefined)
    const got = await window.qa.browser('tabStats', id).catch(() => undefined)
    // (another tab shown meanwhile: its own answer comes next)
    if (curTab() === id) stats.value = got && { ...got, id }
  }
  watch(
    () => [isShown('browser'), curTab()] as const,
    ([open]) => {
      clearInterval(timer)
      timer = undefined
      if (!open) return void (stats.value = undefined)
      void ask()
      timer = setInterval(() => void ask(), EVERY_MS)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearInterval(timer))
  return { stats, now, ask }
}
