import type { SettingsPageView } from '../../settingsPageViews'
import TabletView from '../../../TabletView.vue'

/** «Планшет»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: TabletView, props: { embedded: true }, mount: 'whenOpen' }],
}
