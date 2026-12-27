import { apiMapRecs } from '@shared/browser'
import type { ApiEndpoint } from '@shared/apiMap'
import ApiMapPanel from '../../../../components/ApiMapPanel.vue'
import type { PanelView } from '../panelView'

/** Its panel in the side of the browser. */
export const view: PanelView = {
  is: ApiMapPanel,
  fill: 'side',
  bind: (v) => {
    const { byId, curId, pageShown } = v.tabs
    const s = v.swagger
    return {
      url: byId(curId.value)?.url,
      swagger: s.mapSpec.value,
      api: s.api.value,
      apiBusy: s.apiBusy.value,
      apiError: s.apiError.value,
      apiTried: s.apiTried.value,
      canFind: pageShown(curId.value),
      apiDocs: s.apiDocs.value,
      onFindSwagger: (url?: string) => s.findSwagger(url),
      onClearSwagger: s.clearApi,
      onSwaggerToHttp: s.askToHttp,
      onToHttp: (eps: ApiEndpoint[]) => v.recording.transferOf(apiMapRecs(eps)),
    }
  },
}
