import { computed, ref } from 'vue'
import { presetId, type TermPreset } from '@shared/terminal'
import { presetToKeep, upsertById } from '@shared/terminalEdit'
import { presetGroups, renamePresetGroup, shiftPresetGroup } from '@shared/terminalPresets'
import type { TermConfigState } from './useTermConfig'

/** The preset dialog: a new or an existing preset edited on a copy, kept into the list; removing one. */
export function usePresetEditor({ cfg, saveCfg }: TermConfigState) {
  const editing = ref<TermPreset>()
  const isNew = ref(false)
  const savePresets = () => saveCfg({ presets: cfg.value.presets })

  const groups = computed(() => presetGroups(cfg.value.presets))
  /** A new preset (in a group, when added from its head). */
  function addPreset(group?: string): void {
    editing.value = { id: presetId(), name: '', cmd: '', run: true, ...(group ? { group } : {}) }
    isNew.value = true
  }
  function edit(p: TermPreset): void {
    editing.value = { ...p }
    isNew.value = false
  }
  /** Kept (see presetToKeep: a preset of only a script runs it, one without a name is named by its command). */
  function saveEdit(): void {
    const e = editing.value && presetToKeep(editing.value)
    if (!e) return
    upsertById(cfg.value.presets, e)
    editing.value = undefined
    savePresets()
  }
  function removePreset(p: TermPreset): void {
    if (!confirm(`Удалить пресет «${p.name}»?`)) return
    cfg.value.presets = cfg.value.presets.filter((x) => x.id !== p.id)
    savePresets()
  }
  /** A group renamed; an empty name — the group taken apart, its presets stay. */
  function renameGroup(from: string, to: string): void {
    cfg.value.presets = renamePresetGroup(cfg.value.presets, from, to)
    savePresets()
  }
  function shiftGroup(name: string, step: 1 | -1): void {
    cfg.value.presets = shiftPresetGroup(cfg.value.presets, name, step)
    savePresets()
  }
  return { editing, isNew, groups, addPreset, edit, saveEdit, removePreset, renameGroup, shiftGroup }
}
