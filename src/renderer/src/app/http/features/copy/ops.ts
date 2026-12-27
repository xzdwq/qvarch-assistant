import { withHttpDoc } from '../../../../lib/httpImport'
import { httpRequestOf, textOf } from '../../agentArgs'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { agentCode } from './agent'

export const ops: HttpFeatureOps = { tools: { http_code: (a) => withHttpDoc((d) => agentCode(d, httpRequestOf(d, textOf(a.ref, 'ref')), a.lang), false) } }
