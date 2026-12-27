import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpFolderScript from './HttpFolderScript.vue'
import HttpPostTab from './HttpPostTab.vue'
import HttpPreTab from './HttpPreTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { pre: { view: HttpPreTab, bind: (req) => ({ req }) }, post: { view: HttpPostTab, bind: (req) => ({ req }) } },
  folderTabs: { pre: { view: HttpFolderScript, bind: (folder) => ({ folder, stage: 'pre' }) }, post: { view: HttpFolderScript, bind: (folder) => ({ folder, stage: 'post' }) } },
}
