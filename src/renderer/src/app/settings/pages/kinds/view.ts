import type { SettingsPageView } from '../../settingsPageViews'
import KindsSection from './KindsSection.vue'

/** «Виды занятости»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: KindsSection }],
}
