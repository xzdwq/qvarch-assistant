import { noteNodeName, type GraphNodeKind } from '../../shared/notebook/graph'
import { inFolders } from '../../shared/agent/profiles'
import { splitThingId, thingId, type GraphNode, type ThingId } from '../../shared/things/thing'
import { isThingKind, THING_KINDS, thingKind } from '../../shared/things/things'
import type { WalkEdge, WalkGraph } from '../../shared/things/walk'
import type { GraphStore } from '../vault/graphStore'

/** A thing as a search needs it. */
export interface ViewThing {
  title: string
  words: string
  at: number
}

/** The kinds that are the notebook's files, by their extension. */
const FILE_KINDS = THING_KINDS.filter((k) => k.file)
const kindOfFile = (path: string) => FILE_KINDS.find((k) => path.toLowerCase().endsWith(k.file!))
const isFileKind = (kind: string) => isThingKind(kind) && !!thingKind(kind).file
/** A file's name without its folders and extension. */
const nameOf = (path: string): string => (path.split('/').pop() ?? path).replace(/\.[^.]+$/, '')

/**
 * The whole graph as one question sees it: the notebook's files (their ties — the notes' edges) and the app's other
 * things together. Held to folders — only the files in them are there, whatever is asked. Made anew for each question
 * (the names of the notes are read once for it), what was read is remembered till its end.
 */
export class GraphView implements WalkGraph {
  /** The files shown: id → path. */
  readonly files = new Map<ThingId, string>()
  /** A note by its name as links write it: with its folder; by the name alone — the first so named. */
  private byPath = new Map<string, string>()
  private byName = new Map<string, string>()
  private seen = new Map<ThingId, ViewThing | undefined>()
  private held = new Map<string, readonly ThingId[]>()
  /** Only the files of these folders. */
  readonly closed: boolean

  constructor(
    readonly store: GraphStore,
    files: readonly string[],
    folders: readonly string[] = [],
  ) {
    this.closed = folders.length > 0
    for (const path of files) {
      const kind = kindOfFile(path)
      if (!kind) continue
      // (a link leads where it does in the notebook, a closed note included — it is only not shown)
      this.byPath.set(noteNodeName(path), path)
      const name = noteNodeName(path.split('/').pop() ?? path)
      if (!this.byName.has(name)) this.byName.set(name, path)
      if (inFolders({ folders: [...folders] }, path)) this.files.set(thingId(kind.id, path), path)
    }
  }

  private pathOf(name: string): string | undefined {
    return this.byPath.get(name) ?? this.byName.get(name)
  }
  private idOfFile(path: string | undefined): ThingId | undefined {
    const kind = path === undefined ? undefined : kindOfFile(path)
    return kind && thingId(kind.id, path!)
  }

  thing(id: ThingId): ViewThing | undefined {
    if (this.seen.has(id)) return this.seen.get(id)
    const path = this.files.get(id)
    const t = path !== undefined ? { title: nameOf(path), words: '', at: 0 } : this.closed || isFileKind(splitThingId(id).kind) ? undefined : this.store.things.get([id])[0]
    this.seen.set(id, t)
    return t
  }
  /** The app's other things matching, at most `limit` of a kind: none pushes out the others (their rows remembered: they are asked for next). */
  matching(stems: readonly string[], kinds: readonly string[] | undefined, limit: number, named = ''): ThingId[] {
    if (this.closed) return []
    const rows = THING_KINDS.filter((k) => !k.file && (kinds?.includes(k.id) ?? true)).flatMap((k) => this.store.things.match(stems, [k.id], limit, named))
    for (const r of rows) this.seen.set(r.id, r)
    return rows.map((r) => r.id)
  }

  edges(id: ThingId): WalkEdge[] {
    const { kind, key } = splitThingId(id)
    const list = isFileKind(kind) ? this.store.edgesOf(key) : this.store.things.edgesOf(id)
    return list.map((e) => ({ node: { kind: e.kind, name: e.name }, label: e.label }))
  }
  nodes(id: ThingId): GraphNode[] {
    const { kind, key } = splitThingId(id)
    if (!isThingKind(kind)) return []
    const own = thingKind(kind).node(key)
    if (!isFileKind(kind)) return [own]
    // a file is linked to by its path, by its name alone (when it is the one found so), as a shared document
    const name = noteNodeName(key.split('/').pop() ?? key)
    const doc = this.store.sharedOf(key)
    return [own, ...(name !== own.name && this.pathOf(name) === key ? [{ kind: own.kind, name }] : []), ...(doc ? [{ kind: 'doc' as const, name: doc }] : [])]
  }
  /** The nodes that are files, each how it is found; any other — a thing by its node. */
  private readonly fileOf: Partial<Record<GraphNodeKind, (name: string) => string | undefined>> = {
    note: (name) => this.pathOf(name),
    doc: (name) => this.store.pathOfShared(name),
  }
  thingOf(node: GraphNode): ThingId | undefined {
    const file = this.fileOf[node.kind]
    return file ? this.idOfFile(file(node.name)) : this.store.things.byNode(node)
  }
  holders(node: GraphNode, limit: number, newest = false): readonly ThingId[] {
    const key = `${node.kind}:${node.name}|${limit}|${newest}`
    const was = this.held.get(key)
    if (was) return was
    const notes = this.store.having(node.kind, node.name, limit).flatMap((p) => this.idOfFile(p) ?? [])
    const all = [...notes, ...this.store.things.holders(node.kind, node.name, limit, newest)]
    this.held.set(key, all)
    return all
  }
}
