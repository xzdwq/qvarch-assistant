import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpEnvPicker from './HttpEnvPicker.vue'
import HttpVarsPane from './HttpVarsPane.vue'
import HttpVarSuggest from './HttpVarSuggest.vue'

export const view: HttpFeatureView = { treeBar: HttpEnvPicker, page: HttpVarsPane, over: HttpVarSuggest }
