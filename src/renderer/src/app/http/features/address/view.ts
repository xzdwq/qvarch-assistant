import KvEditor from '../../../../components/KvEditor.vue'
import type { HttpFeatureView } from '../../httpFeatureViews'

export const view: HttpFeatureView = {
  requestTabs: { params: { view: KvEditor, bind: (r) => ({ rows: r.params, keyHint: 'параметр' }) } },
}
