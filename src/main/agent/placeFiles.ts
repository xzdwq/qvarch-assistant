import { open, readdir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { byPlaceOrder, nameMatcher, PLACE_FILE_MAX, PLACE_FIND, PLACE_FIND_SKIPS, PLACE_LIST_MAX, PLACE_READ_MAX, type PlaceEntry } from '../../shared/agent/places'

/**
 * Folders of the computer read for the person (the panel's places) and for an agent (only inside the folders its
 * chat was given): a folder listed, a text file read in parts, files found by name. Nothing here writes.
 */

/** Whether a path lies inside a folder (the folder itself too); both resolved, case as Windows takes it. */
export function isInside(path: string, root: string): boolean {
  const rel = relative(resolve(root), resolve(path))
  const r = process.platform === 'win32' ? rel.toLowerCase() : rel
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}
/**
 * A path an agent may read: resolved against its first folder when relative, refused outside all of them — by the
 * real paths (`..`, another drive, a symbolic link or junction inside pointing out are all refused).
 */
export async function pathInRoots(path: string, roots: readonly string[]): Promise<string> {
  if (!roots.length) throw new Error('У этого чата нет папки компьютера — пользователь выбирает её в шапке чата панели')
  const p = resolve(isAbsolute(path) ? path : join(roots[0], path))
  const refused = () => new Error(`Нет доступа: ${path} — вне папок чата (${roots.join('; ')})`)
  if (!roots.some((r) => isInside(p, r))) throw refused()
  const real = await realpath(p).catch(() => {
    throw new Error(`Нет такого файла или папки: ${path}`)
  })
  const realRoots = await Promise.all(roots.map((r) => realpath(r).catch(() => r)))
  if (!realRoots.some((r) => isInside(real, r))) throw refused()
  return real
}

/** A folder's entries in order (folders first), at most PLACE_LIST_MAX; `more` — how many were left out. */
export async function listPlace(dir: string): Promise<{ entries: PlaceEntry[]; more: number }> {
  const all = await readdir(dir, { withFileTypes: true })
  const shown = all.map((d): PlaceEntry => ({ name: d.name, dir: d.isDirectory() })).sort(byPlaceOrder)
  const head = shown.slice(0, PLACE_LIST_MAX)
  // (the files' sizes and times: one stat each, together; a file gone meanwhile — shown without them)
  await Promise.all(
    head.map(async (e) => {
      try {
        const s = await stat(join(dir, e.name))
        e.mtime = s.mtimeMs
        if (!e.dir) e.size = s.size
      } catch {
        // gone or locked: listed as it is
      }
    }),
  )
  return { entries: head, more: shown.length - head.length }
}

/** A text file's part from `offset` (characters); a binary file or one too large — said instead. */
export async function readPlaceText(file: string, offset = 0): Promise<string> {
  const s = await stat(file)
  if (s.isDirectory()) throw new Error(`${file} — папка (её содержимое — fs_list)`)
  if (s.size > PLACE_FILE_MAX) throw new Error(`Файл слишком большой (${Math.round(s.size / 1024 / 1024)} МБ) — ищите в нём через fs_find по имени или попросите пользователя`)
  const h = await open(file, 'r')
  try {
    const buf = Buffer.alloc(s.size)
    await h.read(buf, 0, s.size, 0)
    // (a zero byte in its beginning: not a text)
    if (buf.subarray(0, 8000).includes(0)) return `Двоичный файл, ${s.size} байт — прочитать как текст нельзя`
    const text = buf.toString('utf8')
    const from = Math.max(0, Math.floor(offset))
    const part = text.slice(from, from + PLACE_READ_MAX)
    const end = from + part.length
    return end < text.length ? `${part}\n… (показано ${from}–${end} из ${text.length} симв.; дальше: offset=${end})` : part
  } finally {
    await h.close()
  }
}

/** Files and folders under `root` whose name matches (`*.ts`, `readme`), nearest first; skipped: VCS, packages. */
export async function findInPlace(root: string, pattern: string): Promise<{ found: string[]; cut: boolean }> {
  const match = nameMatcher(pattern)
  const skip = new Set<string>(PLACE_FIND_SKIPS)
  const found: string[] = []
  let visits = 0
  // (breadth first: the nearer a file, the sooner it is found)
  let level = [root]
  for (let depth = 0; level.length && depth < PLACE_FIND.depth; depth++) {
    const next: string[] = []
    for (const dir of level) {
      let entries
      try {
        entries = await readdir(dir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const e of entries) {
        if (++visits > PLACE_FIND.visits || found.length >= PLACE_FIND.results) return { found, cut: true }
        const p = join(dir, e.name)
        if (match(e.name)) found.push(relative(root, p) + (e.isDirectory() ? '/' : ''))
        if (e.isDirectory() && !skip.has(e.name)) next.push(p)
      }
    }
    level = next
  }
  return { found, cut: false }
}
