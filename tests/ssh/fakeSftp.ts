import type { SFTPWrapper } from 'ssh2'

const DIR = 0o040755
const FILE = 0o100644
const LINK = 0o120777

/** A server's tree for the tests: a folder — its entries, a file — its text; `LINK_TO` — a link; `DENIED` — a folder nobody may read. */
export const LINK_TO = Symbol('link')
export const DENIED = Symbol('denied')
export type FakeNode = { [name: string]: FakeNode } | string | typeof LINK_TO | typeof DENIED

type Cb<T = unknown> = (e: Error | null, v?: T) => void
const fail = (code: number, message: string) => Object.assign(new Error(message), { code })
const modeOf = (n: FakeNode) => (n === LINK_TO ? LINK : typeof n === 'string' ? FILE : DIR)

/** An SFTP channel over a tree in memory: names are taken letter for letter, what is removed is written down. */
export function fakeSftp(tree: { [name: string]: FakeNode }) {
  const removed: string[] = []
  let now = 0
  const seen = { most: 0 }
  const at = (path: string) => path.split('/').filter(Boolean).reduce<FakeNode | undefined>((n, seg) => (n && typeof n === 'object' && Object.hasOwn(n, seg) ? n[seg] : undefined), tree)
  const attrs = (n: FakeNode) => ({ mode: modeOf(n), size: typeof n === 'string' ? Buffer.byteLength(n) : 0, mtime: 1 })
  const later = (fn: () => void) => {
    seen.most = Math.max(seen.most, ++now)
    setTimeout(() => (now--, fn()), 1)
  }
  const stat = (path: string, cb: Cb) => {
    const n = at(path)
    later(() => (n === undefined ? cb(fail(2, 'No such file')) : cb(null, attrs(n))))
  }
  const remove = (path: string, cb: Cb) =>
    later(() => {
      if (at(path) === undefined) return cb(fail(2, 'No such file'))
      removed.push(path)
      const cut = path.lastIndexOf('/')
      const parent = at(path.slice(0, cut)) as { [name: string]: FakeNode }
      delete parent[path.slice(cut + 1)]
      cb(null)
    })
  const sftp = {
    stat,
    lstat: stat,
    readdir: (path: string, cb: Cb) => {
      const n = at(path)
      later(() => {
        if (n === DENIED) return cb(fail(3, 'Permission denied'))
        if (!n || typeof n !== 'object') return cb(fail(2, 'No such file'))
        cb(null, Object.entries(n).map(([filename, node]) => ({ filename, attrs: attrs(node) })))
      })
    },
    unlink: remove,
    rmdir: remove,
    // a file read: its path is its handle
    open: (path: string, _flags: string, cb: Cb) => cb(null, Buffer.from(path)),
    fstat: (h: Buffer, cb: Cb) => stat(h.toString(), cb),
    read: (h: Buffer, buf: Buffer, off: number, len: number, pos: number, cb: (e: Error | null, n: number) => void) => later(() => cb(null, Buffer.from(at(h.toString()) as string).copy(buf, off, pos, pos + len))),
    close: (_h: Buffer, cb: Cb) => cb(null),
    once: () => sftp,
    off: () => sftp,
    end: () => undefined,
  }
  return { sftp: sftp as unknown as SFTPWrapper, removed, seen }
}
