import type { SettingsPageView } from '../../settingsPageViews'
import OutlookSection from './OutlookSection.vue'

/** «Outlook и Teams»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: OutlookSection }],
}
