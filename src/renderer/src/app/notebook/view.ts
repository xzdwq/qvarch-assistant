import { curPane } from '@nb/workspace/paneLayout'
import { cutLine } from '@shared/agent/appContext'
import { lazyView } from '../../lib/lazyView'
import { openNote } from '../../lib/mentions'
import { openPlace } from '../../lib/views'
import type { SectionView } from '../sectionView'

const SELECTION_MAX = 300
const noteName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '')

/** The notebook's screen (kept once opened — the window places it): the note open and the text selected in it are what the agent is told. */
export const view: SectionView = {
  view: lazyView(() => import('./NotebookView.vue')),
  open: () => {
    const path = curPane()?.active
    if (!path) return 'заметка не открыта'
    const selection = String(window.getSelection() ?? '').trim()
    return `открыта заметка «${noteName(path)}» (${path})${selection ? `, выделено: «${cutLine(selection, SELECTION_MAX)}»` : ''}`
  },
  go: (t) => (t.note ? openNote(t.note) : openPlace('notebook')),
}
