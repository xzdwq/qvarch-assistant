import { eachLimited } from '../eachLimited'

/** A file's bytes are asked for in pieces this large (an SFTP server answers up to 32 KB at once), this many at a time. */
const CHUNK = 32 * 1024
const PARALLEL = 64

/** The two ends of a copy, whatever they are (a local file, a server's one). */
export interface CopyEnds {
  /** The file's size now (asked again when it ended sooner than it said). */
  size(): Promise<number>
  /** Bytes from `at` into the buffer's `off`: how many came (0 — the file ends before `at`). */
  read(buf: Uint8Array, off: number, len: number, at: number): Promise<number>
  write(buf: Uint8Array, len: number, at: number): Promise<void>
}

/**
 * A file copied by pieces, several at once, each to its own place; `step` — how much is copied so far. It became
 * shorter meanwhile (a log rotated) — an error: what arrived is a mix of two files. A file that says a larger size
 * than it has (the system's own ones) — copied to its real end. How many bytes were copied.
 */
export async function copyFile(ends: CopyEnds, step: (done: number) => void): Promise<number> {
  const size = await ends.size()
  /** Where the file really ends, as reading showed. */
  let end = size
  let done = 0
  const copyPiece = async (at: number, buf: Uint8Array) => {
    const want = Math.min(CHUNK, size - at)
    for (let got = 0; got < want && at + got < end; ) {
      const n = await ends.read(buf, 0, want - got, at + got)
      if (!n) {
        if ((await ends.size()) < size) throw new Error('файл стал короче во время передачи — повторите её')
        end = Math.min(end, at + got)
        return
      }
      await ends.write(buf, n, at + got)
      got += n
      done += n
      step(done)
    }
  }
  let next = 0
  const lanes = Array.from({ length: Math.min(PARALLEL, Math.ceil(size / CHUNK)) }, () => new Uint8Array(Math.min(CHUNK, size)))
  let failed = false
  await eachLimited(lanes, PARALLEL, async (buf) => {
    while (next < end && !failed) {
      const at = next
      next += CHUNK
      await copyPiece(at, buf).catch((e: unknown) => {
        failed = true
        throw e
      })
    }
  })
  return done
}
