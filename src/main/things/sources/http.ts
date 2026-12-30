import type { HttpFolder, HttpNode, HttpRequest } from '../../../shared/http'
import type { GraphEdge } from '../../../shared/notebook/graph'
import { withoutParams } from '../../../shared/things/openText'
import { thingId, type Thing } from '../../../shared/things/thing'
import { endpointOf } from '../../../notebook/domain/graph/endpoints'
import { ALL, wordsOf, type ThingSource } from '../thingSource'

/** A name that is an address keeps its path only: its parameters and its login may be secret. */
const safeName = (name: string): string => withoutParams(name).trim()
const link = (node: Pick<HttpNode, 'id' | 'name'>): GraphEdge => ({ type: 'links', kind: 'http', name: node.id, label: safeName(node.name) || node.id, line: 0 })

function requestThing(r: HttpRequest, folder: HttpFolder | undefined, names: ReadonlyMap<string, string>): Thing {
  const e = endpointOf(r.url)
  const address = e?.path ? `${r.method} ${e.path}` : r.method
  return {
    id: thingId('http', r.id),
    title: safeName(r.name) || address,
    // (the path and the site only — never a parameter's value, a header, a body, a variable)
    words: wordsOf(address, e?.host),
    at: 0,
    edges: [
      ...(e?.path ? [{ type: 'calls' as const, kind: 'endpoint' as const, name: e.path, label: address, line: 0 }] : []),
      ...(e?.host ? [{ type: 'calls' as const, kind: 'host' as const, name: e.host, label: e.host, line: 0 }] : []),
      ...r.pre.requests.flatMap((id) => (names.has(id) ? [link({ id, name: names.get(id)! })] : [])),
      ...(folder ? [link(folder)] : []),
    ],
  }
}
const folderThing = (f: HttpFolder, parent: HttpFolder | undefined): Thing => ({ id: thingId('http', f.id), title: safeName(f.name) || 'Папка', words: '', at: 0, edges: parent ? [link(parent)] : [] })

/** Every node with its folder, top down. */
const flat = (items: readonly HttpNode[], folder?: HttpFolder): Array<{ node: HttpNode; folder?: HttpFolder }> =>
  items.flatMap((node) => [{ node, folder }, ...(node.type === 'folder' ? flat(node.children, node) : [])])

/** The HTTP section's requests and folders, the collection a batch. */
export const source: ThingSource = {
  batches: () => [ALL],
  read: (app) => {
    const all = flat(app.http.load().items)
    const names = new Map(all.map(({ node }) => [node.id, node.name]))
    return all.map(({ node, folder }) => (node.type === 'folder' ? folderThing(node, folder) : requestThing(node, folder, names)))
  },
  watch: (app, changed) => app.http.onSaved(() => changed(ALL)),
}
