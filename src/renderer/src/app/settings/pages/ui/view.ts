import type { SettingsPageView } from '../../settingsPageViews'
import InterfaceSection from './InterfaceSection.vue'

/** «Интерфейс»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: InterfaceSection }],
}
