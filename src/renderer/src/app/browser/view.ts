import { cutLine } from '@shared/agent/appContext'
import { lazyView } from '../../lib/lazyView'
import { bLayout, placeTab, tabs } from '../../lib/browser'
import { openPlace } from '../../lib/views'
import type { SectionView } from '../sectionView'

/** The browser's screen (kept once opened — the window places it): the tab shown is what the agent is told; an agent opens a page or a tab there. */
export const view: SectionView = {
  view: lazyView(() => import('./BrowserView.vue')),
  open: () => {
    const id = bLayout.panes[bLayout.cur]?.active
    const t = tabs.value.find((x) => x.id === id)
    return t ? `вкладка ${t.id}: «${cutLine(t.title, 120)}» ${t.url}` : 'вкладок нет'
  },
  go: async (t) => {
    if (t.url && !/^https?:\/\//i.test(t.url)) throw new Error('Только http(s) адреса')
    openPlace('browser')
    if (t.url) {
      const tab = await window.qa.browser('create', t.url)
      placeTab(bLayout.cur, tab.id)
    } else if (t.tabId) placeTab(bLayout.cur, t.tabId)
  },
}
