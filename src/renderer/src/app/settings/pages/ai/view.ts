import type { SettingsPageView } from '../../settingsPageViews'
import AgentsSection from './AgentsSection.vue'
import HarnessSection from './HarnessSection.vue'
import AiSection from './AiSection.vue'

/** «ИИ-агенты»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: AgentsSection }, { component: HarnessSection }, { component: AiSection }],
}
