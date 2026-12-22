import { computed, ref, watch } from 'vue'
import { checkProblems } from '../../lib/browser'
import { pointerTravel } from '../../lib/cssZoom'

import { askedPanel } from '../../lib/browserPanelAsk'
import type { PanelMode } from '@shared/browser/sidePanel'

export { PANEL_MODES, type PanelMode } from '@shared/browser/sidePanel'
const REC = 'qa.browser.rec'

/** The side panel at the right: open or not and its width (remembered, dragged), its mode, «Проверка»'s news. */
export function useSidePanel() {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(REC) ?? '{}') as { open?: boolean; w?: number }
    } catch {
      return {}
    }
  })()
  const recOpen = ref(saved.open ?? false)
  const recW = ref(saved.w ?? 420)
  watch([recOpen, recW], () => {
    try {
      localStorage.setItem(REC, JSON.stringify({ open: recOpen.value, w: recW.value }))
    } catch {
      // fine
    }
  })
  function dragRec(e: PointerEvent): void {
    e.preventDefault()
    const d = pointerTravel(e)
    const w0 = recW.value
    const move = (ev: PointerEvent) => (recW.value = Math.min(900, Math.max(300, w0 - d(ev).x)))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const panelMode = ref<PanelMode>('check')
  /** The panel open on this mode. */
  const panelShows = (mode: PanelMode) => recOpen.value && panelMode.value === mode
  /** The panel opened on a mode. */
  function showPanel(mode: PanelMode): void {
    panelMode.value = mode
    recOpen.value = true
  }
  // (asked from elsewhere — an agent's check, its inspector: opened now, or as the browser is first shown)
  watch(
    askedPanel,
    (a) => {
      if (!a) return
      showPanel(a.mode)
      askedPanel.value = undefined
    },
    { immediate: true },
  )
  /** A mode's own button (the history, the passwords): the panel opened on it; on it already — hidden. */
  function togglePanel(mode: PanelMode): void {
    if (panelShows(mode)) recOpen.value = false
    else showPanel(mode)
  }
  /** «Проверка»: the findings not taken into a bug yet — the button's number. */
  const checkNew = computed(() => checkProblems.value.filter((p) => !p.note).length)
  const checkHigh = computed(() => checkProblems.value.some((p) => !p.note && p.sev === 'high'))
  return { recOpen, recW, dragRec, panelMode, panelShows, showPanel, togglePanel, checkNew, checkHigh }
}
