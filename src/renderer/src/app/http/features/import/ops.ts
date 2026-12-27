import { withHttpDoc } from '../../../../lib/httpImport'
import { pickHttp } from '../../../../lib/views'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { takeCurlOf } from './agent'

export const ops: HttpFeatureOps = {
  tools: {
    async http_import_curl(a) {
      const made = await withHttpDoc((d) => takeCurlOf(d, a), true)
      pickHttp(made.id)
      return made.text
    },
  },
}
