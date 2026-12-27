import { withHttpDoc } from '../../../../lib/httpImport'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { deleteEnv, saveEnv, setVars, varsText } from './agent'

export const ops: HttpFeatureOps = {
  tools: {
    http_vars: (a) => withHttpDoc((d) => varsText(d, a.env), false),
    http_vars_set: (a) => withHttpDoc((d) => setVars(d, a), true),
    http_env_save: (a) => withHttpDoc((d) => saveEnv(d, a), true),
    http_env_delete: (a) => withHttpDoc((d) => deleteEnv(d, a.env), true),
  },
}
