import type { SettingsPageView } from '../../settingsPageViews'
import AttributesSection from './AttributesSection.vue'

/** «Атрибуты»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: AttributesSection }],
}
