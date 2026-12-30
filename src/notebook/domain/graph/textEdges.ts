import type { GraphEdge, GraphNodeKind } from '../../../shared/notebook/graph'
import { maskPrivateBlocks } from '../../../shared/notebook/kbChunks'
import { docGraph } from './docGraph'
import { urlsIn } from './endpoints'

/** What a description says it is about: links and addresses (its headings, tags and blocks are its own). */
const ABOUT: readonly GraphNodeKind[] = ['note', 'doc', 'jira', 'event', 'chat', 'endpoint', 'host', 'table']

/** The edges of a text that is no note (a task's, a time block's description): what it links to and names. */
export function textEdges(text: string | undefined): GraphEdge[] {
  if (!text) return []
  const open = maskPrivateBlocks(text)
  const out = docGraph(open).filter((e) => ABOUT.includes(e.kind))
  const add = (e: GraphEdge) => out.some((x) => x.kind === e.kind && x.name === e.name) || out.push(e)
  for (const { path, host, line } of urlsIn(open)) {
    if (path) add({ type: 'mentions', kind: 'endpoint', name: path, label: path, line })
    if (host) add({ type: 'mentions', kind: 'host', name: host, label: host, line })
  }
  return out
}
