import { computed, shallowRef, watch } from 'vue'
import { currentPreset, readPresetStore, type PresetStore } from '@nb/commands/notePresets'
import { shortId } from '@shared/id'

/**
 * The note templates of this app (the panel at the notes' left) and the current one — remembered between runs.
 * Changed only by the pure operations of `commands/notePresets`: `presetStore.value = addPreset(presetStore.value, …)`.
 */
const KEY = 'qa.nb.presets'
function readStore(): PresetStore {
  try {
    return readPresetStore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return readPresetStore(null)
  }
}
export const presetStore = shallowRef<PresetStore>(readStore())
watch(presetStore, (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // not remembered — fine
  }
})
/** The current template (none — no templates yet). */
export const shownPreset = computed(() => currentPreset(presetStore.value))
/** A new id of a template or an item. */
export const newPresetId = () => shortId()
