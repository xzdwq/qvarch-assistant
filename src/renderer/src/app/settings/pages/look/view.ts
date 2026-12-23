import type { SettingsPageView } from '../../settingsPageViews'
import LookSection from './LookSection.vue'

/** «Оформление»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: LookSection }],
}
