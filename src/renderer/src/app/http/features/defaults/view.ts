import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpDefaults from './HttpDefaults.vue'
import HttpDefaultsButton from './HttpDefaultsButton.vue'

export const view: HttpFeatureView = { treeBar: HttpDefaultsButton, drawer: HttpDefaults }
