import { httpRequestOf, textOf } from '../../agentArgs'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { withHttpDoc } from '../../../../lib/httpImport'
import { schemaAnswer } from './agent'
import { schemaOf } from './schemas'

export const ops: HttpFeatureOps = {
  tools: {
    async http_graphql_schema(a) {
      const { req, doc } = await withHttpDoc((d) => ({ req: httpRequestOf(d, textOf(a.ref, 'ref')), doc: d }), false)
      return schemaAnswer(await schemaOf(req, doc, a.refresh === true), a)
    },
  },
}
