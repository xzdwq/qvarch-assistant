import type { AppContextSnapshot } from '@shared/agent/appContext'
import { isAppSection, type AppSection } from '@shared/appSections'
import { bLayout, placeTab } from '../browser'
import { openNote } from '../mentions'
import { openDay, openHttp, openPlace } from '../views'
import { snapshotNow } from './appContextSources'

/** What to open in the section an agent goes to. */
export interface NavTarget {
  note?: string
  url?: string
  tabId?: string
  day?: string
  request?: string
}

/** How each section is gone to, with what in it (nothing named — the section as it is). */
const GO: Record<AppSection, (t: NavTarget) => Promise<void> | void> = {
  notebook: (t) => (t.note ? openNote(t.note) : openPlace('notebook')),
  browser: async (t) => {
    openPlace('browser')
    if (t.url) {
      const tab = await window.qa.browser('create', t.url)
      placeTab(bLayout.cur, tab.id)
    } else if (t.tabId) placeTab(bLayout.cur, t.tabId)
  },
  work: (t) => openDay(t.day ?? ''),
  http: (t) => (t.request ? openHttp(t.request) : openPlace('http')),
  terminal: () => openPlace('terminal'),
  release: () => openPlace('release'),
  tools: () => openPlace('tools'),
  settings: () => openPlace('settings'),
}

/**
 * The window shown at a section (and what is asked opened there) for an agent: inside the window only — it is not
 * brought to the front, the keyboard is not taken from where the person is. Where it is then.
 */
export async function navigateTo(section: string, target: NavTarget = {}): Promise<AppContextSnapshot> {
  if (!isAppSection(section)) throw new Error(`Нет раздела «${section}»`)
  await GO[section](target)
  return snapshotNow()
}
