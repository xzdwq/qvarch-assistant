import { guideChapters } from '@shared/guideText'
import { TERM_HELP } from '../../lib/termHelp'
import type { SectionGuide } from '../sectionGuides'

/** The terminal's guide: tabs, presets, variables, reactions. */
export const guide: SectionGuide = { order: 30, chapters: guideChapters(TERM_HELP, { id: 'terminal', group: 'Терминал', icon: 'terminal' }) }
