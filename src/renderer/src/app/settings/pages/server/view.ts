import type { SettingsPageView } from '../../settingsPageViews'
import ServerSection from './ServerSection.vue'
import ChatSection from './ChatSection.vue'

/** «Сервер и чат»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: ServerSection }, { component: ChatSection }],
}
