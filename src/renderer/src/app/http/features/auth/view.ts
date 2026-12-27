import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpAuthTab from './HttpAuthTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { auth: { view: HttpAuthTab, bind: (r, folders) => ({ auth: r.auth, folders, req: r }) } },
  folderTabs: { auth: { view: HttpAuthTab, bind: (f, folders) => ({ auth: f.auth, folders }) } },
}
