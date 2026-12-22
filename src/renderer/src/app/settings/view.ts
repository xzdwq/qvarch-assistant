import type { PublicSettings } from '@shared/types'
import { lazyView } from '../../lib/lazyView'
import type { SectionView } from '../sectionView'

/** The settings' screen: given the settings, saying when they changed. */
export const view: SectionView = {
  view: lazyView(() => import('./SettingsView.vue')),
  bind: ({ settings, setSettings }) => ({ settings, onChanged: (s: PublicSettings) => setSettings(s) }),
  page: true,
}
