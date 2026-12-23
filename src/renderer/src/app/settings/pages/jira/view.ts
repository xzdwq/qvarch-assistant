import type { SettingsPageView } from '../../settingsPageViews'
import JiraSection from './JiraSection.vue'

/** «Jira»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: JiraSection }],
}
