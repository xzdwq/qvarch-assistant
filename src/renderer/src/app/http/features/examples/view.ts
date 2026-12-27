import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpExampleSave from './HttpExampleSave.vue'
import HttpExamplesTab from './HttpExamplesTab.vue'

export const view: HttpFeatureView = {
  requestTabs: { examples: { view: HttpExamplesTab, bind: (req) => ({ req }) } },
  answerBar: HttpExampleSave,
}
