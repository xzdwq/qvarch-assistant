import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpHeadersTab from './HttpHeadersTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { headers: { view: HttpHeadersTab, bind: (r, folders) => ({ rows: r.headers, folders }) } },
  folderTabs: { headers: { view: HttpHeadersTab, bind: (f, folders) => ({ rows: f.headers ?? [], folders }) } },
}
