import type { SettingsPageView } from '../../settingsPageViews'
import ScheduleSection from './ScheduleSection.vue'
import GeneralSection from './GeneralSection.vue'

/** «Основное»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: ScheduleSection }, { component: GeneralSection }],
}
