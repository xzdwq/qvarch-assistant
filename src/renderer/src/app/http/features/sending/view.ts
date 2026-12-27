import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpSendingTab from './HttpSendingTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { sending: { view: HttpSendingTab, bind: (node, folders) => ({ node, folders }) } },
  folderTabs: { sending: { view: HttpSendingTab, bind: (node, folders) => ({ node, folders }) } },
}
