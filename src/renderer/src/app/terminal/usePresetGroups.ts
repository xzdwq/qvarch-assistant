import { computed, ref, type Ref } from 'vue'
import { movePresetRow, presetGroups, presetRows } from '@shared/terminalPresets'
import { startListDrag } from '../../lib/listDrag'
import { storedRef } from '../../lib/storedRef'
import type { TermConfigState } from './useTermConfig'

/** The presets' list as rows (groups' heads and presets): folding remembered, a preset dragged within and between groups. */
export function usePresetGroups({ cfg, saveCfg }: TermConfigState, listEl: Ref<HTMLElement | undefined>) {
  const foldedNames = storedRef<string[]>('qa.term.presetsFolded', [])
  const folded = computed(() => new Set(foldedNames.value))
  /** The preset dragged, and the groups as they were when it was taken. */
  const drag = ref<{ keep: string; groups: string[] }>()
  const rows = computed(() => presetRows(cfg.value.presets, folded.value, drag.value))

  function toggle(name: string): void {
    foldedNames.value = folded.value.has(name) ? foldedNames.value.filter((n) => n !== name) : [...foldedNames.value, name]
  }
  function startDrag(e: PointerEvent, id: string): void {
    if (!listEl.value || e.button !== 0) return
    const d = { keep: id, groups: presetGroups(cfg.value.presets) }
    drag.value = d
    startListDrag(e, {
      list: listEl.value,
      index: rows.value.findIndex((r) => r.kind === 'preset' && r.preset.id === id),
      move: (from, to) => (cfg.value.presets = movePresetRow(cfg.value.presets, folded.value, d, from, to)),
      done: () => {
        drag.value = undefined
        saveCfg({ presets: cfg.value.presets })
      },
    })
  }
  return { rows, drag, toggle, startDrag }
}
