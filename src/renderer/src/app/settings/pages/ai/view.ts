import type { SettingsPageView } from '../../settingsPageViews'
import AgentsSection from './AgentsSection.vue'
import HarnessSection from './HarnessSection.vue'
import AiSection from './AiSection.vue'
import WorkSection from './WorkSection.vue'

/** «ИИ-агенты»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: AgentsSection }, { component: WorkSection }, { component: HarnessSection }, { component: AiSection }],
}
