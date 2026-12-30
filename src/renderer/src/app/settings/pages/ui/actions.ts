import type { ActionSet } from '../../../../../../shared/actions/action'
import { UI_PRESETS } from '../../../../../../shared/settingsForm'

/** «Интерфейс»: its sets, applied whole. */
export const actions: ActionSet = {
  order: 70,
  of: 'setting:ui',
  actions: {
    preset: {
      title: 'Набор интерфейса',
      words: ['интерфейс', 'набор', 'минимальный', 'минимальный интерфейс', 'всё показывать', 'minimal', 'preset'],
      about: 'что показывают остров и мини-остров: только нужное или всё',
      icon: 'layers',
      takes: { set: { title: 'набор', type: 'choice', options: UI_PRESETS.map(({ id, title, words }) => ({ id, title, words })) } },
      risk: 'write',
      ai: true,
      stays: true,
    },
  },
}
