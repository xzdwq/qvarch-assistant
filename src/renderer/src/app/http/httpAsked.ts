import { onBeforeUnmount } from 'vue'
import { askHttpPart } from '../../lib/screenAsk'
import { HTTP_FEATURES } from './httpFeatures'
import { partsOf } from './httpFeatureViews'
import type { HttpView } from './httpViewContext'

/**
 * What is asked of the section from elsewhere. A request — shown even when it is the one picked already, under a page of
 * a feature. A feature — its page, its drawer, its tab of a request and of a folder.
 */
export function useHttpAsked({ side, tab, folderTab }: HttpView): void {
  const toRequest = () => (side.page.value = undefined)
  window.addEventListener('qa:http-select', toRequest)
  onBeforeUnmount(() => window.removeEventListener('qa:http-select', toRequest))
  const has = (part: 'page' | 'drawer', id: string) => partsOf(part).some((p) => p.id === id)
  askHttpPart.taken((id) => {
    const f = HTTP_FEATURES.find((x) => x.id === id)
    side.page.value = has('page', id) ? id : undefined
    if (has('drawer', id)) {
      side.drawer.value = id
      side.sideHidden.value = false
    }
    tab.value = f?.requestTabs?.[0]?.id ?? tab.value
    folderTab.value = f?.folderTabs?.[0]?.id ?? folderTab.value
  })
}
