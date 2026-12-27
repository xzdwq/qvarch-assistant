import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpBodyTab from './HttpBodyTab.vue'

export const view: HttpFeatureView = { requestTabs: { body: { view: HttpBodyTab, bind: (req) => ({ req }) } } }
