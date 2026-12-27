import { withHttpDoc } from '../../../../lib/httpImport'
import { httpRequestOf, textOf } from '../../agentArgs'
import { httpRunText } from '../../agentRequest'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { historyText } from './agent'

export const ops: HttpFeatureOps = {
  tools: {
    async http_history(a) {
      const id = await withHttpDoc((d) => httpRequestOf(d, textOf(a.ref, 'ref')).id, false)
      if (!a.id) return historyText(await window.qa.httpHistory(id))
      const out = await window.qa.httpHistoryOpen(id, String(a.id))
      if (!out) throw new Error(`Нет запуска ${String(a.id)} — http_history без id покажет список`)
      return httpRunText(out)
    },
  },
}
