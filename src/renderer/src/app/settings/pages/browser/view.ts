import type { SettingsPageView } from '../../settingsPageViews'
import BrowserSection from './BrowserSection.vue'

/** «Браузер»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: BrowserSection }],
}
