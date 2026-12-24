import { open } from 'node:fs/promises'
import type { SFTPWrapper, Stats } from 'ssh2'
import { copyFile } from '../../shared/ssh/copyFile'
import { statOf } from './sftpService'

/** A server's open file: its handle, and calls on it that end even when the channel closes under them. */
async function remoteFile(sftp: SFTPWrapper, path: string, flags: 'r' | 'w') {
  let over = false
  const gone = () => (over = true)
  sftp.once('end', gone).once('close', gone)
  // (ssh2 answers a closed channel's waiting calls with an error, but never a call made after that)
  const call = <T>(fn: (cb: (e: Error | null | undefined, v: T) => void) => void) =>
    new Promise<T>((ok, fail) => (over ? fail(new Error('Соединение закрыто')) : fn((e, v) => (e ? fail(e) : ok(v)))))
  const forget = () => sftp.off('end', gone).off('close', gone)
  try {
    const handle = await call<Buffer>((cb) => sftp.open(path, flags, cb))
    return {
      size: async () => (await call<Stats>((cb) => sftp.fstat(handle, cb)).catch(() => statOf(sftp, path))).size,
      read: (buf: Uint8Array, off: number, len: number, at: number) => call<number>((cb) => sftp.read(handle, buf as Buffer, off, len, at, (e, n) => cb(e, n))),
      write: (buf: Uint8Array, len: number, at: number) => call<void>((cb) => sftp.write(handle, buf as Buffer, 0, len, at, (e) => cb(e, undefined))),
      close: () => call<void>((cb) => sftp.close(handle, (e) => cb(e, undefined))).finally(forget),
    }
  } catch (e) {
    forget()
    throw e
  }
}

/** A server's file copied to a local path (written over); how many bytes it had. */
export async function fetchFile(sftp: SFTPWrapper, from: string, to: string, step: (done: number) => void): Promise<number> {
  const src = await remoteFile(sftp, from, 'r')
  try {
    const dst = await open(to, 'w')
    try {
      return await copyFile({ size: src.size, read: src.read, write: async (buf, len, at) => void (await dst.write(buf, 0, len, at)) }, step)
    } finally {
      await dst.close()
    }
  } finally {
    await src.close().catch(() => undefined)
  }
}

/** A local file copied to a server's path (written over); how many bytes it had. */
export async function sendFile(sftp: SFTPWrapper, from: string, to: string, step: (done: number) => void): Promise<number> {
  const src = await open(from, 'r')
  try {
    const dst = await remoteFile(sftp, to, 'w')
    let sent: number
    try {
      sent = await copyFile({ size: async () => (await src.stat()).size, read: async (buf, off, len, at) => (await src.read(buf, off, len, at)).bytesRead, write: dst.write }, step)
    } catch (e) {
      await dst.close().catch(() => undefined)
      throw e
    }
    // (a server may tell a full disk only here)
    await dst.close()
    return sent
  } finally {
    await src.close()
  }
}
