import type { SettingsPageView } from '../../settingsPageViews'
import SafeSection from './SafeSection.vue'

/** «Сейф»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: SafeSection }],
}
