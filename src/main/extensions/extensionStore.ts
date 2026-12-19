import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'
import { LaterWrite } from '../laterWrite'
import type { BrowserHook, HookHit } from '../../shared/hooks'
import { extensionFromHook, mergeExtension, newExtension, type BrowserExtension } from '../../shared/extensions/model'

/** What is kept on disk. */
interface StoreData {
  extensions: BrowserExtension[]
  /** What each one's search found. */
  hits: Record<string, HookHit[]>
  /** Each one's kept data (its scripts' `storage`). */
  storage: Record<string, Record<string, unknown>>
}
/** One extension's kept data at most (JSON, characters): a runaway script does not fill the disk. */
const STORAGE_MAX = 5_000_000

/**
 * The extensions on disk (data/browser-extensions.json): the extensions, what their searches found, their kept data.
 * The first run takes the hooks of old (data/browser-hooks.json — left as it was) in as extensions.
 */
export class ExtensionStore {
  private readonly file: string
  private data: StoreData
  private readonly saving = new LaterWrite(() => writeJsonAtomic(this.file, this.data), 500)

  constructor(root: string) {
    this.file = join(root, 'browser-extensions.json')
    // (a broken file is set aside: what is in it is not overwritten by the first save)
    const d = readJsonFile<Partial<StoreData>>(this.file) ?? ExtensionStore.fromHooks(root)
    this.data = {
      extensions: Array.isArray(d.extensions) ? d.extensions.map((x) => mergeExtension(newExtension(String(x.id), ''), x)) : [],
      hits: d.hits && typeof d.hits === 'object' ? d.hits : {},
      storage: d.storage && typeof d.storage === 'object' ? d.storage : {},
    }
  }
  /** The hooks of old as extensions (none kept — nothing). */
  private static fromHooks(root: string): Partial<StoreData> {
    const old = readJsonFile<{ hooks?: BrowserHook[]; hits?: Record<string, HookHit[]> }>(join(root, 'browser-hooks.json'))
    if (!old) return {}
    return { extensions: (old.hooks ?? []).map(extensionFromHook), hits: old.hits ?? {} }
  }
  private save(): void {
    this.saving.soon()
  }

  list(): BrowserExtension[] {
    return this.data.extensions
  }
  get(id: string): BrowserExtension | undefined {
    return this.data.extensions.find((x) => x.id === id)
  }
  /** Saved (a new one — no id or an unknown one — gets an id). */
  put(patch: Partial<BrowserExtension>): BrowserExtension {
    const was = patch.id ? this.get(String(patch.id)) : undefined
    const next = mergeExtension(was ?? newExtension(randomUUID(), String(patch.sites?.[0] ?? '')), patch)
    if (was) this.data.extensions[this.data.extensions.indexOf(was)] = next
    else this.data.extensions.push(next)
    this.save()
    return next
  }
  remove(id: string): void {
    this.data.extensions = this.data.extensions.filter((x) => x.id !== id)
    delete this.data.hits[id]
    delete this.data.storage[id]
    this.save()
  }

  hits(id: string): HookHit[] {
    return this.data.hits[id] ?? []
  }
  setHits(id: string, hits: HookHit[]): void {
    if (hits.length) this.data.hits[id] = hits
    else delete this.data.hits[id]
    this.save()
  }

  storage(id: string): Record<string, unknown> {
    return this.data.storage[id] ?? {}
  }
  /** A value of its data set (undefined — taken away); false — too much data, not kept. */
  setStorage(id: string, key: string, value: unknown): boolean {
    const next = { ...this.storage(id) }
    if (value === undefined) delete next[key]
    else next[key] = value
    if (JSON.stringify(next).length > STORAGE_MAX) return false
    this.data.storage[id] = next
    this.save()
    return true
  }
}
