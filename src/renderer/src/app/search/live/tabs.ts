import { isNamed, matchWeight, queryStems } from '@shared/things/matchWords'
import type { LiveSource } from './liveSources'

const TABS_MAX = 5
/** The browser's open tabs. */
export const source: LiveSource = {
  order: 20,
  title: 'Открытые вкладки',
  icon: 'globe',
  home: 'section:browser',
  everywhere: true,
  gives: 'tab',
  does: 'browser.showTab',
  verb: 'показать',
  find: async (q) => {
    const stems = queryStems(q)
    return (await window.qa.browser('list'))
      .filter((t) => t.url && (!q || isNamed(matchWeight(t.title, t.url, stems, q))))
      .slice(0, TABS_MAX)
      .map((t) => ({ key: t.id, title: t.title || t.url, hint: t.url }))
  },
}
