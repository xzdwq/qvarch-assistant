import { HELP, HELP_GROUPS } from '../../lib/helpContent'
import type { SectionGuide } from '../sectionGuides'

/** The notebook's guide: its notes and blocks, the chats and the AI, the testing tools. */
export const guide: SectionGuide = { order: 10, chapters: HELP_GROUPS.flatMap((g) => HELP.filter((s) => s.group === g)) }
