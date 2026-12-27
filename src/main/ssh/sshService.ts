import { dirname, join } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { baseRemote, localSafeName, typedRemote } from '../../shared/ssh/remotePath'
import type { DirSummary, RemoteProps } from '../../shared/ssh/remoteProps'
import { backup, backupSudo, readText, readTextSudo, writeText, writeTextSudo, type RemoteText, type SavedText } from './remoteText'
import { accessArgs, cleanAccessChange, type AccessChange } from '../../shared/ssh/remoteAccess'
import { ACCESS_SCRIPT } from '../../shared/ssh/sudo'
import { runError, SudoRunner } from './sudoRunner'
import { countDir, readProps } from './remoteProps'
import { execText } from './execText'
import { ServerMonitor } from './serverMonitor'
import { isServerMetric, metricDetail, metricScript, type MetricDetail, type ServerMetricId } from '../../shared/ssh/serverMetrics'
import { shCommand } from '../../shared/ssh/serverStats'
import { SSH_OTHERS_VIA, type SecretAsk, type SecretGiven, type SshApi, type SshEmit } from '../../shared/ssh/api'
import type { ForwardStatus } from '../../shared/ssh/forwards'
import type { RemoteListing } from '../../shared/ssh/remoteFiles'
import { cleanSessionInput, sameAddress, type SshSession, type SshSessionInput } from '../../shared/ssh/sessions'
import { SECRET_KINDS } from '../../shared/ssh/signIn'
import type { Transfer } from '../../shared/ssh/transfers'
import { connectedVia, viaChain } from '../../shared/ssh/viaChain'
import { PortForwards } from './portForwards'
import { SecretNeeded } from './secretNeeded'
import { SshSessionStore } from './sessionStore'
import { listDir, makeDir, realPath, removePath, renamePath } from './sftpService'
import { SshConnections, type ConnectionNews } from './sshConnections'
import { WorkLog } from './workLog'
import { newOpenDir, sweepOpened } from './openedFiles'
import { TransferQueue } from './transferQueue'

/** A figure's details come within this. */
const DETAIL_MS = 10_000

/**
 * SSH for the window: the saved sessions, their connections (a terminal tab's shell comes from `connections`), the
 * file explorer's operations and the transfers. Answers the window's calls by name (SshApi).
 */
export class SshService implements SshApi {
  readonly store: SshSessionStore
  readonly connections: SshConnections
  private readonly queue: TransferQueue
  private readonly sudo: SudoRunner
  private readonly tunnels: PortForwards
  private readonly work: WorkLog
  private readonly monitor: ServerMonitor

  constructor(
    root: string,
    private readonly window: () => BrowserWindow | undefined,
    private readonly emit: SshEmit,
  ) {
    this.store = new SshSessionStore(root)
    this.work = new WorkLog(this.store, () => this.tellSessions())
    const news: ConnectionNews = {
      opened: (id) => {
        for (const f of this.store.get(id)?.forwards ?? []) if (f.auto) void this.tunnels.start(id, f).catch(() => undefined)
      },
      closed: (id, reason) => {
        // sudo's password lives as long as the connection
        this.sudo.forget(id)
        this.tunnels.lost(id, reason)
        emit('closed', { id, reason })
      },
    }
    this.connections = new SshConnections(this.store, window, news, this.work)
    this.tunnels = new PortForwards(this.connections, (list) => emit('forwards', list))
    this.sudo = new SudoRunner(this.connections, this.store)
    this.queue = new TransferQueue(this.connections, (list) => emit('transfers', list))
    this.monitor = new ServerMonitor(this.connections, (id, stats) => emit('stats', { id, stats }))
  }

  // ---------- sessions ----------
  sessions(): SshSession[] {
    return this.store.sessions().map((s) => ({ ...s, active: this.work.active(s.id) }))
  }
  private tellSessions(): void {
    this.emit('sessions', this.sessions())
  }
  /**
   * A session saved. Its address changed: the connection to the old one is closed (else everything would go on there);
   * a tab, a transfer or a command still going there — refused: they would end up on two servers under one name.
   * Others connect through it — refused until `sure`: their way changes too.
   */
  saveSession(s: SshSessionInput, sure = false): SshSession {
    const clean = cleanSessionInput(s)
    if (!clean.ok) throw new Error(clean.error)
    const next = clean.session
    if (next.via) {
      const chain = viaChain((id) => (id === next.id ? next : this.store.get(id)), next.id)
      if (!chain.ok) throw new Error(chain.error)
    }
    const was = this.store.get(next.id)
    const moved = !!was && !sameAddress(was, next)
    if (moved && this.connections.inUse(was.id)) throw new Error('Сессия открыта: закройте её вкладки, пробросы и сессии, которые идут через неё, дождитесь передач и команд — потом меняйте адрес или путь')
    const others = moved ? connectedVia(this.store.sessions(), was.id) : []
    if (others.length && sure !== true) throw new Error(`${SSH_OTHERS_VIA}: ${namesOf(others)}. Они тоже пойдут через новый адрес`)
    const saved = this.store.save(next)
    if (moved) this.connections.close(saved.id, 'адрес сессии изменён')
    this.tunnels.edited(saved.id, saved.forwards)
    this.tellSessions()
    return saved
  }
  /** (its open tabs stay until closed; its forwards are nowhere to be seen any more — stopped) */
  deleteSession(id: string): void {
    const others = connectedVia(this.store.sessions(), id)
    if (others.length) throw new Error(`${SSH_OTHERS_VIA}: ${namesOf(others)}. Сначала выберите им другой путь`)
    this.tunnels.edited(id, [])
    this.store.remove(id)
    if (!this.connections.inUse(id)) this.connections.close(id, 'сессия удалена')
    this.tellSessions()
  }
  async connect(id: string, given?: SecretGiven[]): Promise<SecretAsk | undefined> {
    const secrets = (Array.isArray(given) ? given : []).filter((g) => g && typeof g.value === 'string' && SECRET_KINDS.includes(g.kind))
    try {
      await this.connections.connect(id, secrets)
    } catch (e) {
      if (e instanceof SecretNeeded) return e.ask
      throw e
    } finally {
      // a secret may be kept now: the window shows it as kept
      if (secrets.some((g) => g.save)) this.tellSessions()
    }
    return undefined
  }
  async pickKeyFile(): Promise<string | undefined> {
    const dir = join(app.getPath('home'), '.ssh')
    const opts: Electron.OpenDialogOptions = { title: 'Закрытый ключ SSH', defaultPath: existsSync(dir) ? dir : undefined, properties: ['openFile', 'showHiddenFiles'] }
    const w = this.window()
    const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? undefined : r.filePaths[0]
  }

  // ---------- port forwards ----------
  forwards(): ForwardStatus[] {
    return this.tunnels.list()
  }
  async setForward(sessionId: string, forwardId: string, on: boolean): Promise<void> {
    if (!on) return this.tunnels.stop(String(sessionId), String(forwardId))
    const f = this.store.get(String(sessionId))?.forwards.find((x) => x.id === forwardId)
    if (!f) throw new Error('Проброс не найден')
    await this.tunnels.start(sessionId, f)
  }

  // ---------- the file explorer ----------
  async startDir(id: string): Promise<string> {
    const own = this.store.get(id)?.startDir
    const sftp = await this.connections.sftp(id)
    return own ? typedRemote(own) : await realPath(sftp, '.')
  }
  async list(id: string, path: string): Promise<RemoteListing> {
    return listDir(await this.connections.sftp(id), path)
  }
  async mkdir(id: string, path: string): Promise<void> {
    await makeDir(await this.connections.sftp(id), path)
  }
  async rename(id: string, from: string, to: string): Promise<void> {
    await renamePath(await this.connections.sftp(id), from, to)
  }
  async remove(id: string, path: string): Promise<void> {
    await removePath(await this.connections.sftp(id), path)
  }
  upload(id: string, localPaths: string[], remoteDir: string): Promise<void> {
    return this.queue.upload(id, localPaths.filter((p) => typeof p === 'string' && p), remoteDir)
  }
  download(id: string, remotePaths: string[], localDir?: string): Promise<void> {
    return this.queue.download(id, remotePaths, localDir || app.getPath('downloads'))
  }
  open(id: string, remotePath: string): Promise<void> {
    void sweepOpened()
    return this.queue.download(id, [remotePath], newOpenDir(), (t) => void shell.openPath(t.to))
  }
  async readText(id: string, path: string, sudo = false): Promise<RemoteText> {
    if (sudo) return readTextSudo(this.sudo, id, String(path))
    return readText(await this.connections.sftp(id), path)
  }
  async writeText(id: string, path: string, text: string, mtime?: number, force = false, sudo = false): Promise<SavedText> {
    const at = typeof mtime === 'number' ? mtime : undefined
    const sftp = await this.connections.sftp(id)
    if (sudo) return writeTextSudo(this.sudo, sftp, id, String(path), String(text), at, !!force)
    return writeText(sftp, path, String(text), at, !!force)
  }
  async backup(id: string, path: string, sudo = false): Promise<string> {
    if (sudo) return backupSudo(this.sudo, id, String(path))
    return backup(await this.connections.sftp(id), path)
  }
  async setAccess(id: string, path: string, change: AccessChange, sudo = false): Promise<void> {
    const c = cleanAccessChange(change)
    if (!c.ok) throw new Error(c.error)
    const args = accessArgs(String(path), c.change)
    const r = sudo ? await this.sudo.sudo(id, ACCESS_SCRIPT, args) : await this.sudo.self(id, ACCESS_SCRIPT, args)
    if (r.code !== 0) throw runError(r, String(path))
  }
  sudoPassword(id: string, password?: string, useSsh = false): void {
    this.sudo.remember(String(id), typeof password === 'string' ? password : undefined, !!useSsh)
  }
  async saveLocal(name: string, text: string): Promise<string | undefined> {
    const opts: Electron.SaveDialogOptions = { title: 'Сохранить копию на этот ПК', defaultPath: join(app.getPath('downloads'), localSafeName(String(name))) }
    const w = this.window()
    const r = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts)
    if (r.canceled || !r.filePath) return undefined
    writeFileSync(r.filePath, String(text), 'utf8')
    return r.filePath
  }
  async downloadAsk(id: string, entries: Array<{ path: string; dir: boolean }>): Promise<void> {
    const list = Array.isArray(entries) ? entries.filter((e) => e && typeof e.path === 'string' && e.path) : []
    if (!list.length) return
    const w = this.window()
    const start = this.lastDir ?? app.getPath('downloads')
    if (list.length === 1 && !list[0].dir) {
      const opts: Electron.SaveDialogOptions = { title: 'Скачать с сервера', defaultPath: join(start, localSafeName(baseRemote(list[0].path))) }
      const r = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts)
      if (r.canceled || !r.filePath) return
      this.lastDir = dirname(r.filePath)
      return this.queue.downloadAs(id, list[0].path, r.filePath)
    }
    const dir = await this.pickFolder('Скачать с сервера в папку', start)
    if (!dir) return
    this.lastDir = dir
    return this.queue.download(id, list.map((e) => e.path), dir)
  }
  /** The folder the last download went to (the next dialog opens there). */
  private lastDir?: string
  reveal(transferId: string): void {
    const t = this.queue.transfers().find((x) => x.id === String(transferId))
    if (!t?.to || t.dir !== 'down') return
    if (t.state === 'done' && existsSync(t.to)) return shell.showItemInFolder(t.to)
    if (existsSync(dirname(t.to))) void shell.openPath(dirname(t.to))
  }
  async props(id: string, path: string): Promise<RemoteProps> {
    return readProps(this.connections, await this.connections.sftp(id), id, String(path))
  }
  countDir(id: string, path: string): Promise<DirSummary> {
    return countDir(this.connections, id, String(path))
  }
  async pickFiles(): Promise<string[]> {
    const opts: Electron.OpenDialogOptions = { title: 'Загрузить на сервер', properties: ['openFile', 'multiSelections'] }
    const w = this.window()
    const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? [] : r.filePaths
  }
  async pickFolder(title?: string, start?: string): Promise<string | undefined> {
    const opts: Electron.OpenDialogOptions = { title: typeof title === 'string' && title ? title : 'Скачать в папку', defaultPath: typeof start === 'string' && start ? start : undefined, properties: ['openDirectory', 'createDirectory'] }
    const w = this.window()
    const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? undefined : r.filePaths[0]
  }

  // ---------- transfers ----------
  transfers(): Transfer[] {
    return this.queue.transfers()
  }
  cancel(transferId?: string, sessionId?: string): void {
    this.queue.cancel(transferId, sessionId)
  }
  clearEnded(sessionId?: string): void {
    this.queue.clearEnded(sessionId)
  }

  // ---------- the server's figures ----------
  watchStats(id?: string): void {
    this.monitor.watch(typeof id === 'string' && id ? id : undefined)
  }
  async statsDetail(id: string, metric: ServerMetricId): Promise<MetricDetail> {
    if (!isServerMetric(metric)) throw new Error('Нет такого показателя')
    const out = await execText(() => this.connections.execThere(String(id), shCommand(metricScript(metric))), DETAIL_MS)
    if (out === undefined) throw new Error('Сервер не ответил')
    return metricDetail(metric, out)
  }

  /** On quit: transfers and forwards stopped, connections closed. */
  stop(): void {
    this.monitor.watch()
    this.queue.cancel()
    this.tunnels.stopAll()
    this.connections.closeAll()
  }
}
const namesOf = (list: readonly SshSession[]) => list.map((s) => `«${s.name}»`).join(', ')
