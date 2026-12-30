import type { HttpDoc, HttpFolder, HttpNode, HttpRequest } from '../../../../shared/http'
import type { Searched } from '../../../../shared/agent/featureAi'
import type { ToolAccess } from '../../../../shared/agent/turn'
import type { ToolRisk } from '../../../../shared/agent/toolPolicy'

/**
 * A feature of the HTTP section as a module: a folder `app/http/features/<id>/` (its id — the folder's name). Its
 * entry `spec.ts` says all about it — plain TypeScript, read by the window, by main (the agent's tools) and by the
 * tests; relative imports only. Beside it, when it has them: `view.ts` (its tabs and buttons), `ops.ts` (what its
 * agent tools do, in the window), `agent.ts` (the pure part of them). Nothing is listed by hand elsewhere.
 */
export interface HttpFeature extends Searched {
  order: number
  label: string
  /** What it is, in a line: all the agent is told until it asks for the rest. */
  about: string
  ai: HttpFeatureAi
  /** Its tabs of a request's / a folder's page. */
  requestTabs?: readonly HttpTab<HttpRequest>[]
  folderTabs?: readonly HttpTab<HttpFolder>[]
}
export type HttpFeatureAi =
  | {
      /** How it works, in full: given with its tools once they are loaded, and by `http_guide`. */
      guide: string
      /** Tools of its own. */
      tools?: readonly HttpAgentTool[]
      /** What it adds to a request read and saved (`http_get`, `http_save`). */
      request?: NodePart<HttpRequest>
      /** The same of a folder (`http_get`, `http_folder_save`). */
      folder?: NodePart<HttpFolder>
    }
  | { none: string }

export interface HttpTab<T extends HttpNode> {
  id: string
  /** Its place among the page's tabs. */
  order: number
  label: string
  /** The small number beside its name (0 — not shown). */
  count: (node: T) => number
  /** Not every node has it (none — always there). */
  shown?: (node: T, vars: Record<string, string>) => boolean
  /** A part the node is made without: made when the tab opens. */
  prepare?: (node: T) => void
}

/** What an agent's call gives. */
export type AgentArgs = Record<string, unknown>
/** A feature's part of a node in the agent's hands: the fields it may give, how they are put in, how they read. */
export interface NodePart<T extends HttpNode> {
  /** JSON Schema of each field (short: the ways — in the guide). */
  fields: Record<string, unknown>
  /** Only the fields given are set; a wrong one — thrown in words. */
  apply: (node: T, args: AgentArgs, doc: Pick<HttpDoc, 'items'>) => void
  /** In words ('' — nothing set). */
  tell: (node: T, doc: Pick<HttpDoc, 'items'>) => string
}
export interface HttpAgentTool {
  name: string
  access: ToolAccess
  /** `asks` — by the call: `ops.ts` says (its `risks`). */
  risk?: ToolRisk | 'asks'
  description: string
  inputSchema: Record<string, unknown>
}
