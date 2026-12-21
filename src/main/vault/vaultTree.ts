import { readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { filesOf, type VaultNode } from '../../shared/vault'
import { compareTreeNodes } from '../../shared/vaultTree'
import { BOARD_EXT } from '../../shared/whiteboard'
import type { VaultFacts } from './vaultFacts'
import type { VaultFiles } from './vaultFiles'
import type { VaultMeta } from './vaultMeta'

/** The kinds of files the tree lists: a note (.md) and a board (.qboard); anything else is not shown. */
const LISTED: Record<string, { board?: true }> = { '.md': {}, [BOARD_EXT]: { board: true } }

/**
 * The vault as a tree: folders first, then by name (numbers in natural order); dot folders are not listed. Each file
 * with its facts (the shared document it is, its runnable components), a shared folder with its space.
 */
export function readVaultTree(files: VaultFiles, meta: VaultMeta, facts: VaultFacts): VaultNode[] {
  const seen = new Set<string>()
  const walk = (dir: string): VaultNode[] => {
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      return []
    }
    const out: VaultNode[] = []
    for (const name of names) {
      if (name.startsWith('.')) continue
      const file = join(dir, name)
      let st
      try {
        st = statSync(file)
      } catch {
        continue
      }
      const rel = files.rel(file)
      const base = { path: rel, mtime: st.mtimeMs, ctime: st.birthtimeMs || st.ctimeMs, color: meta.colorOf(rel), emoji: meta.emojiOf(rel) }
      if (st.isDirectory()) {
        const children = walk(file)
        let inner: string[] = []
        try {
          inner = readdirSync(file)
        } catch {
          // (listed above already — gone a moment ago)
        }
        const space = facts.spaceOf(file, inner)
        out.push({ ...base, name, dir: true, ...(space ? { space } : {}), children })
        continue
      }
      const ext = extname(name).toLowerCase()
      const kind = LISTED[ext]
      if (!kind) continue
      seen.add(rel)
      const f = facts.of(file, rel, ext, st)
      out.push({ ...base, name: name.slice(0, -ext.length), dir: false, ...kind, pair: meta.pairOf(rel), ...(f.doc ? { doc: f.doc } : {}), ...(f.runs ? { runs: f.runs } : {}), ...(f.chats ? { chats: f.chats } : {}), ...(f.tags ? { tags: f.tags } : {}), ...(f.props ? { props: f.props } : {}) })
    }
    return out.sort(compareTreeNodes)
  }
  const tree = walk(files.root)
  facts.keepOnly(seen)
  return tree
}

/**
 * The tree read once and kept until something it shows changes (`stale()`: a save, a mark, a move, a change seen
 * outside). Kept only while `trusted` (the watcher hears outside changes): otherwise every call reads the disk.
 * The nodes are shared between callers — read-only.
 */
export class VaultTreeCache {
  private tree?: VaultNode[]
  private paths?: string[]

  constructor(
    private readonly read: () => VaultNode[],
    private readonly trusted: () => boolean,
  ) {}

  get(): VaultNode[] {
    if (!this.trusted()) return this.read()
    return (this.tree ??= this.read())
  }
  /** Every note's and board's path (the tree's files). */
  files(): string[] {
    if (!this.trusted()) return filesOf(this.read())
    return (this.paths ??= filesOf(this.get()))
  }
  stale(): void {
    this.tree = undefined
    this.paths = undefined
  }
}
