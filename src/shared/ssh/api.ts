import type { AccessChange } from './remoteAccess'
import type { RemoteListing } from './remoteFiles'
import type { DirSummary, RemoteProps } from './remoteProps'
import type { MetricDetail, ServerMetricId } from './serverMetrics'
import type { ServerStats } from './serverStats'
import type { ForwardStatus } from './forwards'
import type { SshSession, SshSessionInput } from './sessions'
import type { SecretKind } from './signIn'
import type { Transfer } from './transfers'

/** What the window may ask of SSH (one IPC channel, the method's name first). */
export interface SshApi {
  sessions(): SshSession[]
  /**
   * A session saved (a new one gets its id); a bad one — refused with the reason. Its address changed while others
   * connect through it — refused with SSH_OTHERS_VIA until `sure`.
   */
  saveSession(s: SshSessionInput, sure?: boolean): SshSession
  /** (refused while others connect through it) */
  deleteSession(id: string): void
  /**
   * The session's connection made (or the one there taken). A password or a key's passphrase is needed — of this
   * session or of one it goes through — it is told what to ask for: the window asks and calls again with it.
   */
  connect(id: string, given?: SecretGiven[]): Promise<SecretAsk | undefined>
  /** The port forwards that are on, or failed. */
  forwards(): ForwardStatus[]
  /** A session's forward switched on (its failure — in its status; a secret needed — refused as any call) or off. */
  setForward(sessionId: string, forwardId: string, on: boolean): Promise<void>
  /** A private key's file, picked in a dialog: its path. */
  pickKeyFile(): Promise<string | undefined>
  /** The folder the explorer opens: the session's own, else the user's home on the server. */
  startDir(id: string): Promise<string>
  list(id: string, path: string): Promise<RemoteListing>
  mkdir(id: string, path: string): Promise<void>
  rename(id: string, from: string, to: string): Promise<void>
  /** A file, or a folder with everything in it. */
  remove(id: string, path: string): Promise<void>
  /** Local files and folders queued to go into a server's folder. */
  upload(id: string, localPaths: string[], remoteDir: string): Promise<void>
  /** A server's files and folders queued to come to a local folder (none — Загрузки). */
  download(id: string, remotePaths: string[], localDir?: string): Promise<void>
  /**
   * Entries downloaded where the person chooses: one file — a save dialog (its name may be changed), else — a folder
   * dialog. The dialog opens where the last download went. Cancelled — nothing.
   */
  downloadAsk(id: string, entries: Array<{ path: string; dir: boolean }>): Promise<void>
  /** A download's file shown in Windows' Explorer (still coming, failed — its folder). */
  reveal(transferId: string): void
  /** An entry's properties (the explorer's «Свойства»). */
  props(id: string, path: string): Promise<RemoteProps>
  /** A folder's whole size and what is in it (counted by the server; may take long). */
  countDir(id: string, path: string): Promise<DirSummary>
  /** A server's file brought to a temporary folder and opened by the program Windows has for it. */
  open(id: string, remotePath: string): Promise<void>
  /** A text file read for the editor (too big, not text — refused with the reason); `sudo` — read as root. */
  readText(id: string, path: string, sudo?: boolean): Promise<{ text: string; mtime: number; size: number }>
  /**
   * The editor's text saved in place — its owner and rights stay (`note` — they could not be kept); changed on the
   * server since `mtime` — refused (unless `force`); `sudo` — written as root. Its new time.
   */
  writeText(id: string, path: string, text: string, mtime?: number, force?: boolean, sudo?: boolean): Promise<{ mtime: number; note?: string }>
  /** A copy of the file as it is now, next to it: name.backup-YYYY-MM-DD_HH-MM-SS (`sudo` — as root, owner kept). Its path. */
  backup(id: string, path: string, sudo?: boolean): Promise<string>
  /** An entry's rights / owner / group changed (AccessChange; `sudo` — as root). */
  setAccess(id: string, path: string, change: AccessChange, sudo?: boolean): Promise<void>
  /**
   * sudo's password for the session, kept in memory only (dropped when the connection breaks, the app closes or it does
   * not fit; `useSsh` — the kept SSH password);
   * asked for after a call refused with SSH_NEEDS_SUDO, which is then called again.
   */
  sudoPassword(id: string, password?: string, useSsh?: boolean): void
  /** The editor's text saved as a file on this PC (a dialog; cancelled — none). */
  saveLocal(name: string, text: string): Promise<string | undefined>
  /** Files to upload, picked in a dialog. */
  pickFiles(): Promise<string[]>
  /** A local folder, picked in a dialog (`title` — its head; none — «Скачать в папку»; `start` — where it opens). */
  pickFolder(title?: string, start?: string): Promise<string | undefined>
  transfers(): Transfer[]
  /** A transfer stopped (none — every one going and waiting: a session's, or all). */
  cancel(transferId?: string, sessionId?: string): void
  /** The ended transfers dropped from the list (a session's, or all). */
  clearEnded(sessionId?: string): void
  /** The server whose figures are on screen (none — nobody's): they come as `stats` while its connection is there. */
  watchStats(id?: string): void
  /** More about one of its figures (over the connection that is there). */
  statsDetail(id: string, metric: ServerMetricId): Promise<MetricDetail>
}
export const SSH_METHODS: Array<keyof SshApi> = ['sessions', 'saveSession', 'deleteSession', 'connect', 'forwards', 'setForward', 'pickKeyFile', 'startDir', 'list', 'mkdir', 'rename', 'remove', 'upload', 'download', 'downloadAsk', 'reveal', 'props', 'countDir', 'open', 'readText', 'writeText', 'backup', 'setAccess', 'sudoPassword', 'saveLocal', 'pickFiles', 'pickFolder', 'transfers', 'cancel', 'clearEnded', 'watchStats', 'statsDetail']

/** The SSH side's news to the window. */
export interface SshEvents {
  sessions: SshSession[]
  transfers: Transfer[]
  forwards: ForwardStatus[]
  /** A session's connection ended (the server, the network, closed by the app). */
  closed: { id: string; reason: string }
  /** The watched server's figures (null — it does not tell them). */
  stats: { id: string; stats: ServerStats | null }
}
export type SshEventName = keyof SshEvents
export type SshEventArgs = { [K in SshEventName]: [type: K, payload: SshEvents[K]] }[SshEventName]
export type SshEmit = <K extends SshEventName>(type: K, payload: SshEvents[K]) => void

/** What a connection needs the person to type, and for which session (its own, or one it goes through). */
export interface SecretAsk {
  sessionId: string
  kind: SecretKind
  /** Why it is asked, said to the person: none kept, it did not fit; whose it is. */
  reason: string
}
/** What the person typed for it (`save` — kept for next time). */
export interface SecretGiven {
  sessionId: string
  kind: SecretKind
  value: string
  save: boolean
}
/** The start of the error a connection gives when it needs a secret (none kept, or the kept one did not fit). */
export const SSH_NEEDS: Record<SecretKind, string> = { password: 'Нужен пароль', passphrase: 'Нужна фраза ключа' }
/** A call failed only because a password or a key's passphrase has to be typed. */
export const needsPassword = (message: string) => Object.values(SSH_NEEDS).some((start) => message.includes(start))
/** The start of the error a save gives when other sessions connect through the one whose address changes. */
export const SSH_OTHERS_VIA = 'Через эту сессию подключаются'
/** The start of the error a save gives when the file changed on the server after it was opened. */
export const SSH_REMOTE_CHANGED = 'Файл на сервере изменился'
/** The end of the error SFTP gives when the signed-in user may not do it (the window offers sudo). */
export const SSH_NO_ACCESS = 'нет доступа'
export const noAccess = (message: string) => message.endsWith(`: ${SSH_NO_ACCESS}`)
/** The starts of the errors reading a file for the editor gives when it is not for the editor (Windows opens it then). */
export const SSH_TOO_BIG = 'Файл слишком большой для редактора'
export const SSH_NOT_TEXT = 'Это не текстовый файл'
export const notEditable = (message: string) => message.startsWith(SSH_TOO_BIG) || message.startsWith(SSH_NOT_TEXT)
/** The start of the error a sudo call gives when it needs sudo's password (none given, or it did not fit). */
export const SSH_NEEDS_SUDO = 'Нужен пароль sudo'
export const needsSudo = (message: string) => message.includes(SSH_NEEDS_SUDO)
