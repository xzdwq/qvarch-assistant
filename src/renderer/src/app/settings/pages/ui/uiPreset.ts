import { UI_PRESETS, uiPresetPrefs, type UiPreset } from '@shared/settingsForm'

/** A set of the interface applied at once (its section's buttons and the search): its title. */
export async function applyUiPreset(id: UiPreset): Promise<string> {
  const { pill, dock, island } = uiPresetPrefs(id, (await window.qa.getSettings()).ui)
  await window.qa.updateSettings({ ui: { pill, dock, island } })
  return UI_PRESETS.find((p) => p.id === id)!.title
}
