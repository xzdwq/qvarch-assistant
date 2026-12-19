import type { AppContextSnapshot } from '@shared/agent/appContext'
import type { AppSection } from '@shared/appSections'
import { curPane } from '@nb/workspace/paneLayout'
import { bLayout, tabs } from '../browser'
import { readStoredText } from '../storedRef'
import { todayKey } from '../today'
import { dayFocus, view } from '../views'

const noteName = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/i, '')
/** The text selected in the window (one's notes: what the agent is asked about). */
const selected = () => String(window.getSelection() ?? '').trim() || undefined

/** What each section has open now (the window's state; nothing asked of main). */
const SOURCES: Record<AppSection, () => AppContextSnapshot> = {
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
  work: () => ({ section: 'work', day: dayFocus.value?.day ?? todayKey.value }),
  http: () => {
    const id = readStoredText('qa.http.sel')
    return { section: 'http', ...(id ? { request: { id, title: id } } : {}) }
  },
  terminal: () => ({ section: 'terminal' }),
  release: () => ({ section: 'release' }),
  tools: () => ({ section: 'tools' }),
  settings: () => ({ section: 'settings' }),
}

/** Where the person is now (the main area's section), as an agent is told of it. */
export const snapshotNow = (): AppContextSnapshot => SOURCES[view.value]()
/** The note open in the notebook now (none — none open). */
export const openNotePath = (): string | undefined => curPane()?.active
