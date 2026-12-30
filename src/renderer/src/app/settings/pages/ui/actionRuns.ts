import type { ActionRun } from '@shared/actions/action'
import type { UiPreset } from '@shared/settingsForm'
import { applyUiPreset } from './uiPreset'

export const runs: Record<string, ActionRun> = {
  async preset({ set }) {
    return { said: `Интерфейс: ${(await applyUiPreset(set as UiPreset)).toLowerCase()}` }
  },
}
