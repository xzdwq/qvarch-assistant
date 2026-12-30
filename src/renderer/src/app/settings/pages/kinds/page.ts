import { PERSON_SETS, type SettingsPage } from '../../settingsPage'

/** «Виды занятости» in the settings. */
export const page: SettingsPage = {
  order: 20,
  icon: 'tag',
  label: 'Виды занятости',
  words: ['виды занятости', 'kinds', 'категории', 'цвета видов'],
  relates: ['section:work'],
  ai: PERSON_SETS('список видов, их цвета и значки (агент лишь ставит вид записям)'),
}
