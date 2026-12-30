import { shell } from 'electron'
import { existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { basename, extname, join, sep } from 'node:path'
import { audiosOf, imagesOf, UNTITLED_NOTE, type VaultEntryKind, type VaultHit, type VaultNode } from '../shared/vault'
import { findNode } from '../shared/vaultTree'
import { BOARD_EXT } from '../shared/whiteboard'
import type { DocBundle, PlacedDoc } from '../shared/docBundle'
import type { AgentLines } from '../shared/notebook/agentLines'
import { NO_DOC_AI, type DocAi } from '../shared/agent/docAi'
import { cleanName, VaultFiles } from './vault/vaultFiles'
import { VaultMeta } from './vault/vaultMeta'
import { VaultRuns } from './vault/vaultRuns'
import { VaultMedia } from './vault/vaultMedia'
import { VaultBundles } from './vault/vaultBundle'
import { VaultWatcher } from './vault/vaultWatcher'
import { readVaultTree, VaultTreeCache } from './vault/vaultTree'
import { VaultFacts } from './vault/vaultFacts'
import { VaultLookup } from './vault/vaultLookup'
import { VaultGraph } from './vault/vaultGraph'
import type { GraphReason, NotebookGraph, RelatedNote } from '../shared/notebook/graph'
import type { KbHit } from './vault/graphStore'

/** A new thing's default name and extension, by its kind. */
const NEW_KIND: Record<VaultEntryKind, { name: string; ext: string }> = {
  note: { name: UNTITLED_NOTE, ext: '.md' },
  board: { name: 'Доска', ext: BOARD_EXT },
  folder: { name: 'Новая папка', ext: '' },
}

/**
 * The notebook: plain Markdown files in data/vault (folders are sections) — like an Obsidian vault, they can be
 * opened by any editor. Voice recordings of the notes go to vault/.audio (dot folders are not listed).
 * Paths between main and the renderer are relative to the vault, with "/" separators.
 * This class is the vault's one face: it keeps the files, the marks, the runs, the media, the bundles and the
 * watcher in step (a move / delete reaches them all).
 */
/** Who is told of the vault's changes: notes and folders changed outside; media files that appeared (any way). */
export interface VaultListeners {
  onChange: (paths: string[]) => void
  onMedia: (rels: string[]) => void
}

export class Vault {
  readonly root: string
  private files: VaultFiles
  private meta: VaultMeta
  private runs: VaultRuns
  private media: VaultMedia
  private bundles: VaultBundles
  private watcher: VaultWatcher
  /** The tree's facts of the files (shared, runnable components), read only when a file changed. */
  private facts = new VaultFacts()
  /** The notes' graph (tags, links, what their components work with), kept up to date in the background. */
  private graph: VaultGraph
  /** The tree kept between the changes of what it shows. */
  private trees: VaultTreeCache
  /** The read-only lookups: the search, the event mentions, the notes that have a text. */
  private lookup: VaultLookup

  constructor(dataRoot: string, listen: VaultListeners) {
    this.root = join(dataRoot, 'vault')
    mkdirSync(this.root, { recursive: true })
    this.files = new VaultFiles(this.root)
    this.meta = new VaultMeta(this.files)
    this.runs = new VaultRuns(this.files)
    this.media = new VaultMedia(this.files, (needle) => this.lookup.usedBy(needle), (rel) => listen.onMedia([rel]))
    this.bundles = new VaultBundles(this.files, this.meta, this.runs, this.media, (dir, kind, name, text) => this.create(dir, kind, name, text))
    // (trusted only while the watcher hears the outside changes)
    this.trees = new VaultTreeCache(() => readVaultTree(this.files, this.meta, this.facts), () => this.watcher.active)
    this.graph = new VaultGraph(dataRoot, { abs: (rel) => this.files.abs(rel), files: () => this.trees.files() })
    this.lookup = new VaultLookup({
      tree: () => this.tree(),
      read: (p) => this.read(p),
      graph: this.graph,
      ownDocAi: () => this.meta.allDocAi(),
      sharedDocAi: (doc) => this.sharedMeta(doc),
    })
    // a note changed outside is indexed again as a saved one is
    this.watcher = new VaultWatcher(
      this.files,
      (paths) => {
        for (const p of paths) this.graph.touched(p)
        listen.onChange(paths)
      },
      listen.onMedia,
      () => this.trees.stale(),
    )
  }

  /** The tree, read again on the next ask: whatever it shows changed (the files, a mark, a shared folder's link). */
  treeChanged(): void {
    this.trees.stale()
  }
  /** A change of what the tree shows: done, then the tree read again (even when it failed half-way). */
  private changing<T>(fn: () => T): T {
    try {
      return fn()
    } finally {
      this.trees.stale()
    }
  }

  // ---------- marks ----------
  /** A colour mark (undefined — none). */
  setColor(rel: string, color?: string): void {
    this.changing(() => this.meta.setColor(rel, color))
  }
  /** An emoji mark (undefined — none); it can stand together with the colour. */
  setEmoji(rel: string, emoji?: string): void {
    this.changing(() => this.meta.setEmoji(rel, emoji))
  }
  /** A note and a board linked (b undefined — unlinked). */
  setPair(a: string, b?: string): void {
    this.changing(() => this.meta.setPair(a, b))
  }

  /** The lines AI agents wrote in a personal note. */
  agentLines(rel: string): AgentLines {
    return this.meta.agentLinesOf(rel)
  }
  setAgentLines(rel: string, lines: AgentLines): void {
    this.meta.setAgentLines(rel, lines)
  }

  /** The AI's memory and journal of a personal note. */
  docAi(rel: string): DocAi {
    return this.meta.docAiOf(rel)
  }
  setDocAi(rel: string, ai: DocAi): void {
    this.meta.setDocAi(rel, ai)
  }

  // ---------- the runs of a runnable note ----------
  runRead(rel: string): string | undefined {
    return this.runs.read(rel)
  }
  runWrite(rel: string, json: string): void {
    this.runs.write(rel, json)
  }
  /** A block's files of its last run (screenshots, the trace…): vault/.runs/<note>/<block>/ (on disk). */
  runDir(rel: string, key: string): string {
    return this.runs.dir(rel, key)
  }
  /**
   * A note's metadata cleared — what the app keeps of it beside its text: its runs (results, screenshots, traces), the
   * AI's memory and journal, the lines its agents wrote. Its own marks (colour, emoji, a linked board) stay.
   */
  clearMeta(rel: string): void {
    this.files.abs(rel)
    this.runs.remap(rel, undefined)
    this.meta.setDocAi(rel, NO_DOC_AI)
    this.meta.setAgentLines(rel, {})
  }
  /** The folder all the runs' files are under (the trace viewer gives nothing else). */
  get runsRoot(): string {
    return this.runs.root
  }
  /** Marks, links and runs follow a rename / move (`to` undefined — deleted: they go); so do the others told. */
  private remapMeta(from: string, to?: string): void {
    this.runs.remap(from, to)
    this.meta.remap(from, to)
    this.trees.stale()
    for (const fn of this.remapListeners) fn(from, to)
  }
  private readonly remapListeners = new Set<(from: string, to?: string) => void>()
  /** Told of every rename / move / delete of a note or a folder (what keeps notes by their path follows them). */
  onRemap(fn: (from: string, to?: string) => void): () => void {
    this.remapListeners.add(fn)
    return () => this.remapListeners.delete(fn)
  }

  // ---------- tree and files ----------
  /** The vault as a tree (kept between changes: read-only, shared by the callers). */
  tree(): VaultNode[] {
    return this.trees.get()
  }
  /** Every note's and board's path. */
  filePaths(): string[] {
    return this.trees.files()
  }
  read(rel: string): string {
    return this.files.read(rel)
  }
  write(rel: string, text: string): void {
    // (its time and facts are in the tree)
    this.changing(() => this.files.write(rel, text))
    this.graph.touched(rel)
  }
  /**
   * An edited note saved over the text it was made from (`was`). The file has another one (changed outside a moment
   * ago) — nothing is written, that text is returned: the two are to be brought together first.
   */
  save(rel: string, text: string, was: string): string | undefined {
    const other = this.files.changedSince(rel, was)
    if (other === undefined) this.write(rel, text)
    return other
  }

  /** A new note / board / folder in `dir` with a free name ("Без названия", "Без названия 2", …). Returns its path. */
  create(dir: string, kind: VaultEntryKind, name?: string, text = ''): string {
    return this.changing(() => {
      const base = this.files.abs(dir)
      mkdirSync(base, { recursive: true })
      const { name: def, ext } = NEW_KIND[kind]
      const file = this.files.freeFile(base, cleanName(name || def), ext)
      if (kind === 'folder') mkdirSync(file)
      else this.write(this.files.rel(file), text)
      return this.files.rel(file)
    })
  }

  /** Rename / move a note or folder; the new path (a free one if taken). */
  move(from: string, toDir: string, name?: string): string {
    return this.changing(() => this.moveNow(from, toDir, name))
  }
  private moveNow(from: string, toDir: string, name?: string): string {
    const src = this.files.abs(from)
    if (!existsSync(src)) throw new Error('Файл не найден')
    const isDir = statSync(src).isDirectory()
    const dst = this.files.abs(toDir)
    if (isDir && (dst === src || dst.startsWith(src + sep))) throw new Error('Нельзя переместить папку в саму себя')
    // a note stays .md, a board stays .qboard
    const ext = isDir ? '' : extname(src).toLowerCase() === BOARD_EXT ? BOARD_EXT : '.md'
    const want = cleanName(name ?? (isDir ? basename(src) : basename(src, ext)))
    const same = join(dst, want + ext)
    if (same.toLowerCase() === src.toLowerCase()) {
      // only the letter case changed (or nothing): the same file, renamed in place
      if (same === src) return this.files.rel(src)
      renameSync(src, same)
      return this.followMove(this.files.rel(src), this.files.rel(same))
    }
    const file = this.files.freeFile(dst, want, ext)
    mkdirSync(dst, { recursive: true })
    renameSync(src, file)
    return this.followMove(this.files.rel(src), this.files.rel(file))
  }
  /** What hangs on a moved path follows it: the read cache, the marks and runs (and their listeners), the graph. */
  private followMove(before: string, after: string): string {
    this.files.forgetUnder(before)
    this.remapMeta(before, after)
    this.graph.moved(before, after)
    return after
  }

  /** To the recycle bin (can be restored from there). */
  async remove(rel: string): Promise<void> {
    if (!rel) throw new Error('Нельзя удалить хранилище')
    const file = this.files.abs(rel)
    // the recordings of the notes go with them (when no other note embeds them)
    const gone = new Set<string>()
    const pics = new Set<string>()
    const collect = (p: string) => {
      try {
        const text = this.read(p)
        for (const a of audiosOf(text)) gone.add(a)
        for (const i of imagesOf(text)) pics.add(i)
      } catch {
        // unreadable — nothing to collect
      }
    }
    if (statSync(file).isDirectory()) {
      const walk = (ns: VaultNode[]) => ns.forEach((n) => (n.dir ? walk(n.children ?? []) : collect(n.path)))
      walk(findNode(this.tree(), rel)?.children ?? [])
    } else collect(rel)
    try {
      await shell.trashItem(file)
    } finally {
      this.trees.stale()
    }
    this.files.forgetUnder(rel)
    this.remapMeta(rel)
    this.graph.removed(rel)
    await this.media.trashUnused(gone, pics)
  }

  /** A note's / folder's full path on the computer. */
  absPath(rel: string): string {
    return this.files.abs(rel)
  }
  reveal(rel: string): void {
    const file = this.files.abs(rel)
    if (rel) shell.showItemInFolder(file)
    else void shell.openPath(file)
  }

  // ---------- search ----------
  /** The notes' graph as the app-wide search takes it: its index, whether it is behind, where the other things are kept. */
  get index(): Pick<VaultGraph, 'indexed' | 'behind' | 'things'> {
    return this.graph
  }
  /** Every event mentioned in the notes (qvarch://event/<day>/<id>): its id → the notes (paths). */
  eventMentions(): Record<string, string[]> {
    return this.lookup.eventMentions()
  }
  /** «Связи»: the notes linking here, and the related ones with why. */
  related(rel: string): { backlinks: string[]; related: RelatedNote[] } {
    return this.graph.related(rel)
  }
  /** The knowledge base: the notes' pieces matching a query, best first (each with its note and lines). */
  kbSearch(q: string, limit: number): KbHit[] {
    return this.graph.kbSearch(q, limit)
  }
  /** The notes a query finds by their graph (`#тег`, a table, a request…), with why. */
  graphSearch(q: string): Map<string, GraphReason[]> {
    return this.graph.search(q)
  }
  /** Every tag of the notes with how many have it. */
  tags(): Array<{ name: string; label: string; count: number }> {
    return this.graph.tags()
  }
  /** The notes tagged so (nested tags too). */
  tagged(tag: string): string[] {
    return this.graph.tagged(tag)
  }
  /** The whole notebook as a graph to draw. */
  notebookGraph(): NotebookGraph {
    return this.graph.notebook()
  }
  /** A shared note's metadata by its document (where the shared states are kept; set once they are). */
  sharedMeta: (doc: string) => DocAi = () => NO_DOC_AI
  /** The notes a query finds: by name and text, by their graph, by their AI metadata (see VaultLookup.search). */
  search(q: string, limit = 60): VaultHit[] {
    return this.lookup.search(q, limit)
  }
  /** The notes and boards that have this text as it is (`limit` — at most this many found). */
  notesWith(needle: string, limit = Infinity): string[] {
    return this.lookup.notesWith(needle, limit)
  }

  // ---------- audio and pictures of the notes ----------
  saveAudio(bytes: Uint8Array): string {
    return this.media.saveAudio(bytes)
  }
  readAudio(rel: string): Uint8Array {
    return this.media.readAudio(rel)
  }
  deleteAudio(rel: string): boolean {
    return this.media.deleteAudio(rel)
  }
  restoreAudio(rel: string, bytes: Uint8Array): void {
    this.media.restoreAudio(rel, bytes)
  }
  saveImage(bytes: Uint8Array): string {
    return this.media.saveImage(bytes)
  }
  readImage(rel: string): Uint8Array {
    return this.media.readImage(rel)
  }
  deleteImage(rel: string): boolean {
    return this.media.deleteImage(rel)
  }
  restoreImage(rel: string, bytes: Uint8Array): void {
    this.media.restoreImage(rel, bytes)
  }
  clipImage(save: boolean): Promise<{ sig: string; rel?: string }> {
    return this.media.clipImage(save)
  }
  fetchImage(url: string): Promise<string> {
    return this.media.fetchImage(url)
  }
  /** A picture or a recording kept in the vault, by its bytes / by its address (what it is — by the bytes). */
  saveMedia(bytes: Uint8Array): string {
    return this.media.saveMedia(bytes)
  }
  fetchMedia(url: string): Promise<string> {
    return this.media.fetchMedia(url)
  }

  // ---------- a document packed into one file (.qvdoc) and back ----------
  hasRuns(rel: string): boolean {
    return this.bundles.hasRuns(rel)
  }
  exportDoc(rel: string, withRuns: boolean, app?: string): { bundle: DocBundle; missing: string[] } {
    return this.bundles.exportDoc(rel, withRuns, app)
  }
  importDoc(b: DocBundle, dir: string): PlacedDoc {
    // (its notes are written and marked past `write`)
    return this.changing(() => this.bundles.importDoc(b, dir))
  }
  /** A bundle's original, where it was exported from in this vault (none — not here). */
  originalOf(b: DocBundle): PlacedDoc | undefined {
    return this.bundles.originalOf(b)
  }

  // ---------- changes made outside (another editor, Explorer) ----------
  watch(): void {
    this.watcher.start()
    this.graph.start()
  }
  stop(): void {
    this.watcher.stop()
    this.graph.close()
  }
}
