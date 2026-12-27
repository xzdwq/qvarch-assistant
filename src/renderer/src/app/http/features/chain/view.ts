import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpChainTab from './HttpChainTab.vue'

export const view: HttpFeatureView = { folderTabs: { chain: { view: HttpChainTab, bind: (folder) => ({ folder }) } } }
