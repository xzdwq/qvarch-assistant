import type { HttpDoc, HttpRequest } from '@shared/http'
import { findNode } from '@shared/http'
import { takeDocVars } from '@shared/httpEnv'
import { mayChange, ONLY_BY_HAND } from '@shared/httpGuard'
import { withHttpDoc } from '../../lib/httpImport'
import { results } from '../../lib/httpRuns'
import { pickHttp } from '../../lib/views'
import { folderAt, httpRequestOf, textOf } from './agentArgs'
import { httpFolderText, httpOutline, httpRequestText, httpRunText, removeHttpNode, upsertHttpFolder, upsertHttpRequest } from './agentRequest'
import { httpGuideText } from './agentTools'
import type { AgentArgs } from './httpFeature'
import type { HttpFeatureOps } from './httpFeatureOps'

/**
 * An agent's HTTP tools in the window (the collection lives here when the section is open): what it makes or changes
 * is picked in the section, a request run shows its answer there as the person's own run would. The features' own
 * tools — in their `ops.ts`, found by the build.
 */
const clone = <T extends HttpRequest | HttpDoc>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const refOf = (a: AgentArgs) => textOf(a.ref, 'ref')
const requestOf = (a: AgentArgs) => withHttpDoc((d) => ({ req: clone(httpRequestOf(d, refOf(a))), doc: clone(d) }), false)
/** Changed and picked: what it is now. */
async function saved(change: (doc: HttpDoc) => { id: string; text: string }): Promise<string> {
  const r = await withHttpDoc(change, true)
  pickHttp(r.id)
  return r.text
}

const OWN: HttpFeatureOps = {
  risks: {
    async http_run(a) {
      const { req, doc } = await requestOf(a)
      return mayChange(doc, [req]) ? 'risky' : 'write'
    },
  },
  tools: {
    http_list: () => withHttpDoc(httpOutline, false),
    http_guide: (a) => Promise.resolve(httpGuideText(typeof a.feature === 'string' && a.feature ? a.feature : undefined)),
    http_get: (a) =>
      withHttpDoc((doc) => {
        const ref = refOf(a)
        const folder = findNode(doc.items, ref)?.type === 'request' ? undefined : folderAt(doc, ref)
        return folder ? httpFolderText(folder, doc) : httpRequestText(httpRequestOf(doc, ref), doc)
      }, false),
    http_save: (a) =>
      saved((doc) => {
        const r = upsertHttpRequest(doc, a)
        return { id: r.id, text: httpRequestText(r, doc) }
      }),
    http_folder_save: (a) =>
      saved((doc) => {
        const f = upsertHttpFolder(doc, a)
        return { id: f.id, text: httpFolderText(f, doc) }
      }),
    http_delete: async (a) => `Удалено: ${await withHttpDoc((doc) => removeHttpNode(doc, refOf(a)), true)}`,
    async http_run(a) {
      const { req, doc } = await requestOf(a)
      pickHttp(req.id)
      const out = await window.qa.httpRun(req, doc)
      results.set(req.id, out)
      if (Object.keys(out.vars).length) await withHttpDoc((d) => takeDocVars(d, out.env, out.vars), true)
      return out.needsYes ? `${httpRunText(out)}\n${ONLY_BY_HAND}` : httpRunText(out)
    },
  },
}

const FOUND = import.meta.glob<HttpFeatureOps>('./features/*/ops.ts', { eager: true, import: 'ops' })
const ALL = [OWN, ...Object.values(FOUND)]
const TOOLS = new Map(ALL.flatMap((o) => Object.entries(o.tools)))
const RISKS = new Map(ALL.flatMap((o) => Object.entries(o.risks ?? {})))
const called = <T,>(from: Map<string, T>, tool: unknown): T => {
  const f = from.get(String(tool))
  if (!f) throw new Error(`Нет инструмента ${String(tool)}`)
  return f
}

/** The section's side of the tools: a tool done, how risky its call is. */
export const httpOps = {
  httpTool: async (a: Record<string, unknown>) => called(TOOLS, a.tool)((a.args ?? {}) as AgentArgs),
  httpRisk: async (a: Record<string, unknown>) => called(RISKS, a.tool)((a.args ?? {}) as AgentArgs),
}
