import { guideChapters } from '@shared/guideText'
import { HTTP_HELP } from '../../lib/httpHelp'
import type { SectionGuide } from '../sectionGuides'

/** The HTTP client's guide: the variables, the scripts, the import. */
export const guide: SectionGuide = { order: 20, chapters: guideChapters(HTTP_HELP, { id: 'http', group: 'HTTP', icon: 'api' }) }
