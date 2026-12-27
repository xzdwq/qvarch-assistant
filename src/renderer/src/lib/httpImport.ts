import { shallowRef, triggerRef } from 'vue'
import type { HttpDoc, HttpFolder, HttpKV, HttpNode } from '@shared/http'
import { importInto } from '@shared/httpCollection'

/**
 * The HTTP collection wherever it is now: the open section keeps its own copy and saves it — a change goes into that
 * copy; the section closed — into its file. Without this the open section would save its copy over what was written
 * (a recorded chain, the API map's calls, a Swagger's operations, an agent's request would be lost).
 */
type Holder = () => Promise<HttpDoc>
let holder: Holder | undefined

/** The collection as the notes show its variables (undefined — not asked for yet, or not read). */
const seen = shallowRef<HttpDoc>()
let followed = false
/** Read anew, once somebody follows it: the open section's copy (alive), else the file's. */
export async function httpDocChanged(): Promise<void> {
  if (!followed) return
  seen.value = await withHttpDoc((doc) => doc, false).catch(() => seen.value)
  triggerRef(seen)
}
/** The collection followed: what it holds now, and after every change. */
export function followHttpDoc(): Readonly<typeof seen> {
  if (!followed) {
    followed = true
    void httpDocChanged()
  }
  return seen
}

/** The open HTTP section lends its collection while it lives (the returned function lets go). */
export function holdHttpDoc(fn: Holder): () => void {
  holder = fn
  void httpDocChanged()
  return () => {
    if (holder === fn) holder = undefined
  }
}

/** Something done with the collection (`save` — it changes it): the section's copy, else the file's. */
export async function withHttpDoc<T>(fn: (doc: HttpDoc) => T, save: boolean): Promise<T> {
  if (holder) return fn(await holder())
  const doc = await window.qa.httpLoad()
  const out = fn(doc)
  if (save) {
    await window.qa.httpSave(JSON.parse(JSON.stringify(doc)) as HttpDoc)
    void httpDocChanged()
  }
  return out
}

const firstRequest = (n: HttpNode): string | undefined => (n.type === 'request' ? n.id : n.children.map(firstRequest).find(Boolean))
/** The folder's first request (to show), else the folder. */
export const firstRequestOf = (f: HttpFolder): string => firstRequest(f) ?? f.id

/** Requests (and variables) into the HTTP section, wherever it is now. */
export async function importToHttp(folder: HttpFolder | undefined, vars: Array<HttpKV & { secret?: boolean }>): Promise<void> {
  const f = folder && (JSON.parse(JSON.stringify(folder)) as HttpFolder)
  const v = JSON.parse(JSON.stringify(vars)) as typeof vars
  if (holder) return importInto(await holder(), f, v)
  if (f) {
    await window.qa.httpImport(f, v)
    void httpDocChanged()
  }
}
