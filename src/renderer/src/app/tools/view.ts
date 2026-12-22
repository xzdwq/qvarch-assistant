import { lazyView } from '../../lib/lazyView'
import type { SectionView } from '../sectionView'

/** «Инструменты»' screen (kept once opened — the window places it). */
export const view: SectionView = { view: lazyView(() => import('./ToolsView.vue')) }
