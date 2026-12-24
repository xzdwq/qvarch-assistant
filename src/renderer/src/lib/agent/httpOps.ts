import type { HttpDoc, HttpRequest } from '@shared/http'
import { takeRunVars } from '@shared/httpCollection'
import { httpOutline, httpRequestOf, httpRequestText, httpRunText, removeHttpNode, upsertHttpRequest, type HttpRequestInput } from '@shared/httpAgent'
import { withHttpDoc } from '../httpImport'
import { results } from '../httpRuns'
import { pickHttp } from '../views'

/**
 * An agent's HTTP tools in the window (the collection lives here when the section is open): the outline, a request,
 * a request made or changed (picked in the section), a request run — its result shown in the section as the
 * person's own run's would be, the variables it set kept.
 */
export const httpOps = {
  httpList: () => withHttpDoc(httpOutline, false),
  httpGet: (a: Record<string, unknown>) => withHttpDoc((doc) => httpRequestText(httpRequestOf(doc, String(a.ref ?? ''))), false),
  async httpSave(a: Record<string, unknown>) {
    const r = await withHttpDoc((doc) => {
      const made = upsertHttpRequest(doc, a as HttpRequestInput)
      return { id: made.id, text: httpRequestText(made) }
    }, true)
    pickHttp(r.id)
    return r.text
  },
  httpDelete: async (a: Record<string, unknown>) => `Удалено: ${await withHttpDoc((doc) => removeHttpNode(doc, String(a.ref ?? '')), true)}`,
  async httpRun(a: Record<string, unknown>) {
    const { req, doc } = await withHttpDoc((d) => ({ req: clone(httpRequestOf(d, String(a.ref ?? ''))), doc: clone(d) }), false)
    pickHttp(req.id)
    const out = await window.qa.httpRun(req, doc)
    results.set(req.id, out)
    if (Object.keys(out.vars).length) await withHttpDoc((d) => takeRunVars(d.vars, out.vars), true)
    return httpRunText(out)
  },
} satisfies Record<string, (a: Record<string, unknown>) => Promise<string>>

const clone = <T extends HttpRequest | HttpDoc>(x: T): T => JSON.parse(JSON.stringify(x)) as T
