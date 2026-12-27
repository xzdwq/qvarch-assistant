import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpChecksTab from './HttpChecksTab.vue'

export const view: HttpFeatureView = { requestTabs: { checks: { view: HttpChecksTab, bind: (req) => ({ req }) } } }
