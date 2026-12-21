import { basename } from 'node:path'
import type { VaultHit, VaultNode } from '../../shared/vault'
import { NO_DOC_AI, type DocAi } from '../../shared/agent/docAi'
import { metaHits } from '../../shared/agent/docAiSearch'
import { eventMentions, searchNotes, type ReadNote } from './vaultSearch'
import type { VaultGraph } from './vaultGraph'

/** What the lookups read: the tree, the notes' texts, the graph, the AI metadata (one's own and the shared notes'). */
export interface VaultLookupSource {
  tree: () => VaultNode[]
  read: ReadNote
  graph: VaultGraph
  ownDocAi: () => Map<string, DocAi>
  sharedDocAi: (doc: string) => DocAi
}

/** The vault's read-only lookups over its notes: the search, the event mentions, the notes that have a text. */
export class VaultLookup {
  constructor(private readonly src: VaultLookupSource) {}

  /** Every event mentioned in the notes (qvarch://event/<day>/<id>): its id → the notes (paths). */
  eventMentions(): Record<string, string[]> {
    return eventMentions(this.src.tree(), this.src.read)
  }

  /**
   * All notes whose name or text has the query (any case), a few matching lines of each; the ones its graph finds
   * (`#тег`, a table, a request…) — with why; the ones whose metadata has it (the AI's memory, its turns) — with where.
   */
  search(q: string, limit = 60): VaultHit[] {
    const tree = this.src.tree()
    const hits = searchNotes(tree, this.src.read, q, limit)
    const add = (path: string, more: Pick<VaultHit, 'via' | 'meta'>) => {
      const hit = hits.find((h) => h.path === path)
      if (hit) Object.assign(hit, more)
      else if (hits.length < limit) hits.push({ path, name: basename(path, '.md'), inName: false, count: 0, lines: [], ...more })
    }
    for (const [path, via] of this.src.graph.search(q)) add(path, { via })
    const own = this.src.ownDocAi()
    const walk = (ns: VaultNode[]): void =>
      ns.forEach((n) => {
        if (n.dir) return walk(n.children ?? [])
        if (n.board) return
        const ai = n.doc ? this.src.sharedDocAi(n.doc) : (own.get(n.path) ?? NO_DOC_AI)
        const meta = ai.memory || ai.turns.length ? metaHits(ai, q) : []
        if (meta.length) add(n.path, { meta })
      })
    walk(tree)
    return hits
  }

  /** The notes and boards that have this text as it is (`limit` — at most this many found). */
  notesWith(needle: string, limit = Infinity): string[] {
    const out: string[] = []
    const walk = (ns: VaultNode[]): void => {
      for (const n of ns) {
        if (out.length >= limit) return
        if (n.dir) walk(n.children ?? [])
        else if (this.readOr(n.path).includes(needle)) out.push(n.path)
      }
    }
    walk(this.src.tree())
    return out
  }

  /** Some note or board has this text. */
  usedBy(needle: string): boolean {
    return this.notesWith(needle, 1).length > 0
  }

  private readOr(rel: string): string {
    try {
      return this.src.read(rel)
    } catch {
      return ''
    }
  }
}
