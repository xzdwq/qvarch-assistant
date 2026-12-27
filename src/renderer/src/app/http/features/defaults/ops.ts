import { withHttpDoc } from '../../../../lib/httpImport'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { settingsText } from './agent'

export const ops: HttpFeatureOps = { tools: { http_settings: (a) => withHttpDoc((d) => settingsText(d, a), Object.keys(a).length > 0) } }
