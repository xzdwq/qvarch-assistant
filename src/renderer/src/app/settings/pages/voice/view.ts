import type { SettingsPageView } from '../../settingsPageViews'
import VoiceSection from './VoiceSection.vue'

/** «Голос»'s panels, top to bottom. */
export const view: SettingsPageView = {
  panels: [{ component: VoiceSection }],
}
