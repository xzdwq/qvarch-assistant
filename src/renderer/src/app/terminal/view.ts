import { lazyView } from '../../lib/lazyView'
import { openTerminal } from '../../lib/termDock'
import type { SectionView } from '../sectionView'

/** The terminal's screen (the one terminal — the window moves it between its panel and the section). */
export const view: SectionView = { view: lazyView(() => import('./TerminalView.vue')), offMenu: openTerminal }
