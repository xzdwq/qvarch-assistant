import { lazyView } from '../../lib/lazyView'
import type { SectionView } from '../sectionView'

/** The release's screen. */
export const view: SectionView = { view: lazyView(() => import('./ReleaseView.vue')) }
