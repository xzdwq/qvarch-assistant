import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { SFTPWrapper } from 'ssh2'
import { baseRemote, entryPath, isEntryName, localSafeName } from '../../shared/ssh/remotePath'
import { kindOfMode } from '../../shared/ssh/remoteFiles'
import { partName, skippedLinksText, tellEvery, transferEnded, transfersToStart, trimEnded, type Transfer, type TransferDir } from '../../shared/ssh/transfers'
import { fetchFile, sendFile } from './fileCopy'
import { makeDirs, readDir, replaceKeeping, sftpError, statOf } from './sftpService'
import type { SshConnections } from './sshConnections'

/** What a transfer does once it arrived (the file opened by Windows' program for it). */
type After = (t: Transfer) => void

/** Files and folders being gathered into the queue (a folder is read one by one): what it goes over, may be stopped. */
interface Walk {
  sessionId: string
  dir: TransferDir
  sftp: SFTPWrapper
  stopped: boolean
  /** The links met inside the folder being walked (they are not followed). */
  links: string[]
}
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * The transfers between the PC and the servers: folders unfolded into files, a few at a time, each over an SFTP
 * channel of its own (cancel = that channel closed; a finished one's channel serves the next file); a file is written
 * under a temporary name and renamed when whole. What cannot be read or made is a failed line of the list — the rest
 * goes on.
 */
export class TransferQueue {
  private list: Transfer[] = []
  private readonly channels = new Map<string, SFTPWrapper>()
  /** Channels of finished transfers waiting for the next file, by session. */
  private readonly spare = new Map<string, SFTPWrapper[]>()
  private readonly walks = new Set<Walk>()
  private readonly after = new Map<string, After>()
  private tellTimer?: NodeJS.Timeout

  constructor(
    private readonly conns: SshConnections,
    private readonly tell: (list: Transfer[]) => void,
  ) {}

  transfers(): Transfer[] {
    return this.list
  }

  /** Local files and folders into a server's folder. */
  async upload(id: string, localPaths: string[], remoteDir: string): Promise<void> {
    await this.walk(id, 'up', async (w) => {
      for (const p of localPaths) if (existsSync(p)) await this.takeUp(w, p, entryPath(remoteDir, basename(p)))
    })
  }
  private async takeUp(w: Walk, from: string, to: string): Promise<void> {
    if (w.stopped) return
    await this.orFailed(w, from, to, async () => {
      const st = statSync(from)
      if (!st.isDirectory()) return this.add(w, from, to, st.size)
      await makeDirs(w.sftp, to)
      for (const d of readdirSync(from, { withFileTypes: true })) {
        if (d.isSymbolicLink()) w.links.push(d.name)
        else if (d.isDirectory() || d.isFile()) await this.takeUp(w, join(from, d.name), entryPath(to, d.name))
      }
    })
  }

  /** A server's files and folders into a local folder (`after` — done with each file once it arrived). */
  async download(id: string, remotePaths: string[], localDir: string, after?: After): Promise<void> {
    await this.walk(id, 'down', async (w) => {
      for (const p of remotePaths) {
        const to = join(localDir, localSafeName(baseRemote(p)))
        await this.orFailed(w, p, to, async () => {
          const st = await statOf(w.sftp, p).catch((e: unknown) => Promise.reject(sftpError(e, p)))
          if (kindOfMode(st.mode) === 'dir') await this.takeDirDown(w, p, to)
          else this.add(w, p, to, st.size, after)
        })
      }
    })
  }
  /** One server file to an exact local path (what is there is replaced once the file is whole). */
  async downloadAs(id: string, remote: string, to: string): Promise<void> {
    await this.walk(id, 'down', async (w) => {
      const st = await statOf(w.sftp, remote).catch((e: unknown) => Promise.reject(sftpError(e, remote)))
      this.add(w, remote, to, st.size)
    })
  }
  private async takeDirDown(w: Walk, remote: string, local: string): Promise<void> {
    if (w.stopped) return
    await this.orFailed(w, remote, local, async () => {
      mkdirSync(local, { recursive: true })
      const entries = await readDir(w.sftp, remote).catch((e: unknown) => Promise.reject(sftpError(e, remote)))
      for (const r of entries) {
        if (!isEntryName(r.filename)) continue
        const from = entryPath(remote, r.filename)
        const to = join(local, localSafeName(r.filename))
        switch (kindOfMode(r.attrs.mode)) {
          case 'dir':
            await this.takeDirDown(w, from, to)
            break
          case 'link':
            w.links.push(r.filename)
            break
          case 'file':
            this.add(w, from, to, r.attrs.size)
        }
      }
    })
  }

  /** Files gathered into the queue over the session's channel, then started — the ones gathered before an error too. */
  private async walk(sessionId: string, dir: TransferDir, gather: (w: Walk) => Promise<void>): Promise<void> {
    const sftp = await this.conns.sftp(sessionId)
    const release = this.conns.hold(sessionId)
    const w: Walk = { sessionId, dir, sftp, stopped: false, links: [] }
    this.walks.add(w)
    try {
      await gather(w)
    } finally {
      this.walks.delete(w)
      if (w.links.length) this.note(w, 'skipped', w.links[0], '', skippedLinksText(w.links))
      this.pump()
      release()
    }
  }
  /** A part of a walk: what fails in it is told as a failed line, the walk goes on. */
  private async orFailed(w: Walk, from: string, to: string, part: () => Promise<void>): Promise<void> {
    try {
      await part()
    } catch (e) {
      this.note(w, 'failed', from, to, messageOf(e))
    }
  }

  private add(w: Walk, from: string, to: string, size: number, after?: After): void {
    if (w.stopped) return
    const t: Transfer = { id: randomUUID(), sessionId: w.sessionId, dir: w.dir, from, to, name: nameOf(w.dir, from), size, done: 0, state: 'queued' }
    this.list.push(t)
    if (after) this.after.set(t.id, after)
    this.changed()
  }
  /** A line that only tells something: nothing is transferred for it. */
  private note(w: Walk, state: 'failed' | 'skipped', from: string, to: string, error: string): void {
    this.list.push({ id: randomUUID(), sessionId: w.sessionId, dir: w.dir, from, to, name: nameOf(w.dir, from), size: 0, done: 0, state, error, endedAt: Date.now() })
    this.changed()
  }

  /** As many queued transfers started as there are free places. */
  private pump(): void {
    for (const t of transfersToStart(this.list)) void this.run(t)
    this.endSpare()
  }
  private async run(t: Transfer): Promise<void> {
    t.state = 'running'
    t.startedAt = Date.now()
    this.changed()
    let release: (() => void) | undefined
    try {
      const sftp = await this.channelFor(t.sessionId)
      // (held once connected: a connection made just now is the one to keep)
      release = this.conns.hold(t.sessionId)
      this.channels.set(t.id, sftp)
      // (cancelled while its channel was being opened)
      if (t.state !== 'running') throw new Error('cancelled')
      t.size = await (t.dir === 'up' ? this.put(sftp, t) : this.get(sftp, t))
      if (t.state === 'running') t.state = 'done'
      t.done = t.size
      this.keepSpare(t)
    } catch (e) {
      // (cancelled: its channel was closed — that is the error it ends with)
      if (t.state === 'running') {
        t.state = 'failed'
        t.error = messageOf(e)
      }
      void this.dropPart(t)
    } finally {
      t.endedAt = Date.now()
      this.endChannel(t.id)
      this.changed()
      const after = this.after.get(t.id)
      this.after.delete(t.id)
      if (after && t.state === 'done') after(t)
      this.pump()
      release?.()
    }
  }
  /** A transfer that did not arrive leaves no half file behind (its temporary file removed where it was being written). */
  private async dropPart(t: Transfer): Promise<void> {
    const part = partName(t.to, t.id)
    try {
      if (t.dir === 'down') {
        if (existsSync(part)) unlinkSync(part)
        return
      }
      const sftp = await this.conns.sftp(t.sessionId)
      await new Promise<void>((ok) => sftp.unlink(part, () => ok()))
    } catch {
      // the connection is gone: the temporary file stays there
    }
  }
  private step = (t: Transfer) => (done: number) => {
    t.done = done
    this.changed()
  }
  private async put(sftp: SFTPWrapper, t: Transfer): Promise<number> {
    const part = partName(t.to, t.id)
    try {
      const size = await sendFile(sftp, t.from, part, this.step(t))
      await replaceKeeping(sftp, part, t.to)
      return size
    } catch (e) {
      throw sftpError(e, t.to)
    }
  }
  private async get(sftp: SFTPWrapper, t: Transfer): Promise<number> {
    const part = partName(t.to, t.id)
    mkdirSync(dirname(t.to), { recursive: true })
    const size = await fetchFile(sftp, t.from, part, this.step(t)).catch((e: unknown) => Promise.reject(sftpError(e, t.from)))
    if (existsSync(t.to)) unlinkSync(t.to)
    renameSync(part, t.to)
    return size
  }

  /**
   * Transfers stopped — one, a session's (`sessionId`), or every one going and waiting: a waiting one never starts, a
   * going one's channel is closed; folders still being gathered are gathered no further.
   */
  cancel(transferId?: string, sessionId?: string): void {
    for (const t of this.list) {
      if ((transferId && t.id !== transferId) || (sessionId && t.sessionId !== sessionId) || transferEnded(t)) continue
      t.state = 'cancelled'
      t.endedAt = Date.now()
      this.after.delete(t.id)
      this.endChannel(t.id)
    }
    if (!transferId) for (const w of this.walks) if (!sessionId || w.sessionId === sessionId) w.stopped = true
    this.changed()
  }
  /** The ended transfers forgotten (a session's, or all). */
  clearEnded(sessionId?: string): void {
    this.list = this.list.filter((t) => !transferEnded(t) || (sessionId && t.sessionId !== sessionId))
    this.changed()
  }

  /** A channel for a transfer: a spare one, else a new one (closed by itself while spare — forgotten). */
  private async channelFor(sessionId: string): Promise<SFTPWrapper> {
    const spare = this.spare.get(sessionId)?.pop()
    if (spare) return spare
    const ch = await this.conns.ownSftp(sessionId)
    ch.once('close', () => {
      const list = this.spare.get(sessionId)
      if (list?.includes(ch)) list.splice(list.indexOf(ch), 1)
    })
    return ch
  }
  /** A finished transfer's channel kept for the next file of its session. */
  private keepSpare(t: Transfer): void {
    const ch = this.channels.get(t.id)
    if (!ch) return
    this.channels.delete(t.id)
    this.spare.set(t.sessionId, [...(this.spare.get(t.sessionId) ?? []), ch])
  }
  /** Spare channels closed where no file waits for one. */
  private endSpare(): void {
    for (const [sessionId, list] of this.spare) {
      if (this.list.some((t) => t.sessionId === sessionId && t.state === 'queued')) continue
      this.spare.delete(sessionId)
      list.splice(0).forEach(endSftp)
    }
  }
  private endChannel(id: string): void {
    const ch = this.channels.get(id)
    this.channels.delete(id)
    if (ch) endSftp(ch)
  }
  private changed(): void {
    this.tellTimer ??= setTimeout(() => {
      this.tellTimer = undefined
      this.list = trimEnded(this.list)
      this.tell(this.list)
    }, tellEvery(this.list.length))
  }
}

const nameOf = (dir: TransferDir, from: string) => (dir === 'up' ? basename(from) : baseRemote(from))
function endSftp(ch: SFTPWrapper): void {
  try {
    ch.end()
  } catch {
    // gone already
  }
}
