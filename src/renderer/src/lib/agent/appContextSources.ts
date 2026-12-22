import type { AppContextSnapshot, AreaSnapshot } from '@shared/agent/appContext'
import { isAppSection, type AppSection } from '@shared/appSections'
import { focusedArea, split } from '../appSplit'
import { curPane } from '@nb/workspace/paneLayout'
import { bLayout, tabs } from '../browser'
import { readStoredText } from '../storedRef'
import { view } from '../views'
import { readBoardDay } from '../../tracker/board/useBoardPeriod'

const noteName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '')
/** The text selected in the window (one's notes: what the agent is asked about). */
const selected = () => String(window.getSelection() ?? '').trim() || undefined

/** What each section has open now (the window's state; nothing asked of main). */
const SOURCES: Record<AppSection, () => AreaSnapshot> = {
  notebook: () => {
    const path = curPane()?.active
    const selection = selected()
    return { section: 'notebook', ...(path ? { note: { path, title: noteName(path), ...(selection ? { selection } : {}) } } : {}) }
  },
  browser: () => {
    const id = bLayout.panes[bLayout.cur]?.active
    const t = tabs.value.find((x) => x.id === id)
    return { section: 'browser', ...(t ? { tab: { id: t.id, url: t.url, title: t.title } } : {}) }
  },
  // the day the board shows (chosen there or opened from elsewhere — both end in its remembered day)
  work: () => ({ section: 'work', day: readBoardDay() }),
  http: () => {
    const id = readStoredText('qa.http.sel')
    return { section: 'http', ...(id ? { request: { id, title: id } } : {}) }
  },
  terminal: () => ({ section: 'terminal' }),
  release: () => ({ section: 'release' }),
  tools: () => ({ section: 'tools' }),
  settings: () => ({ section: 'settings' }),
}

/** Where the person is now: the main area's section; the window split — the split's one too, and the area worked in. */
export function snapshotNow(): AppContextSnapshot {
  const main = SOURCES[view.value]()
  const s = split.section
  if (!s || !isAppSection(s) || s === view.value) return main
  return { ...main, split: SOURCES[s](), ...(focusedArea.value === 'split' ? { at: 'split' as const } : {}) }
}
/** The section the person works in now (of a split window — the area last worked in). */
export function sectionNow(): AppSection {
  const s = split.section
  return s && isAppSection(s) && s !== view.value && focusedArea.value === 'split' ? s : view.value
}
/** The note open in the notebook now (none — none open). */
export const openNotePath = (): string | undefined => curPane()?.active
