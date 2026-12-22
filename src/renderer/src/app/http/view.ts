import { lazyView } from '../../lib/lazyView'
import { readStoredText } from '../../lib/storedRef'
import { openHttp, openPlace } from '../../lib/views'
import type { SectionView } from '../sectionView'

/** HTTP's screen: the request picked is what the agent is told; an agent opens a request there. */
export const view: SectionView = {
  view: lazyView(() => import('./HttpView.vue')),
  open: () => {
    const id = readStoredText('qa.http.sel')
    return id ? `запрос «${id}» (${id})` : undefined
  },
  go: (t) => (t.request ? openHttp(t.request) : openPlace('http')),
}
