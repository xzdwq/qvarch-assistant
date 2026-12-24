import { markRaw, reactive, ref, watch } from 'vue'
import type { TermSession } from '@shared/terminal'
import { isDirEntry, type RemoteEntry, type RemoteListing } from '@shared/ssh/remoteFiles'
import { entryPath, isEntryName, parentRemote } from '@shared/ssh/remotePath'
import { sameAddress } from '@shared/ssh/sessions'
import { remoteError } from '@shared/remoteError'
import { lineClearKey } from '@shared/terminal'
import { shellQuote } from '@shared/ssh/remoteShell'
import { useSshSessions, useSshTransfers, withConnected } from '../../lib/ssh'
import type { TermShells } from './useTermShells'
import type { SftpEditor } from './useSftpEditor'

/** One SSH tab's file explorer: where it is, what is there, what is picked, what is being named. */
export interface Explorer {
  tabId: string
  sessionId: string
  path: string
  listing?: RemoteListing
  loading: boolean
  error: string
  selected: Set<string>
  /** A name being typed: a new folder, or an entry renamed. */
  naming?: { kind: 'mkdir' | 'rename'; entry?: RemoteEntry; value: string }
  /** It and the terminal go together: the terminal's folder followed, a folder opened here typed in as `cd`. */
  sync: boolean
  /** Opened at the session's own folder: the terminal is taken there once its folder is known (not the other way). */
  lead: boolean
}
/** Who moved the explorer: the person (the terminal follows), the terminal (it follows), its opening (neither). */
type MovedBy = 'person' | 'terminal' | 'start'

const PREFS_KEY = 'qa.term.sftp'
const readPrefs = (): { width?: number; hidden?: boolean } => {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { width?: number; hidden?: boolean }
  } catch {
    return {}
  }
}

/**
 * The file explorers beside the SSH tabs (as MobaXterm's): one per tab, opened at the session's folder (else the
 * home); listing, going in and up, new folder, rename, remove, upload (dropped from Windows' Explorer or picked),
 * download, open. A connection that needs a password asks for it and the action is tried once more.
 */
export function useSftpPanels(shells: TermShells, editor: SftpEditor) {
  const explorers = reactive(new Map<string, Explorer>())
  const sshSessions = useSshSessions()
  const saved = readPrefs()
  const width = ref(saved.width ?? 340)
  /** The explorers hidden (the terminal takes the width). */
  const hidden = ref(!!saved.hidden)
  watch([width, hidden], () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ width: width.value, hidden: hidden.value }))
    } catch {
      // fine
    }
  })

  /**
   * A call to the server, connected again when the connection broke (a password asked when needed); a failure is said
   * under the list (`live` — unless the answer is no longer waited for).
   */
  async function withConnection<T>(ex: Explorer, fn: () => Promise<T>, live = () => true): Promise<T | undefined> {
    ex.error = ''
    try {
      return await withConnected(ex.sessionId, fn)
    } catch (e) {
      if (live()) ex.error = remoteError(e)
      return undefined
    }
  }
  /** What each explorer is busy with, numbered: only the latest shows its answer and ends the loading. */
  const turns = new Map<string, number>()
  function newTurn(ex: Explorer): () => boolean {
    const my = (turns.get(ex.tabId) ?? 0) + 1
    turns.set(ex.tabId, my)
    ex.loading = true
    return () => turns.get(ex.tabId) === my
  }
  /** The terminal's folder waiting for the listing on its way (tab → timer). */
  const following = new Map<string, ReturnType<typeof setTimeout>>()

  /** The explorer of an SSH tab (made at its first showing; its folder is opened by `begin`). */
  function explorerOf(s: TermSession): Explorer | undefined {
    if (!s.ssh) return undefined
    let ex = explorers.get(s.id)
    if (!ex) {
      const own = !!sshSessions.value.find((x) => x.id === s.ssh!.id)?.startDir
      ex = reactive<Explorer>({ tabId: s.id, sessionId: s.ssh.id, path: '', loading: false, error: '', selected: new Set(), sync: true, lead: own })
      explorers.set(s.id, ex)
    }
    return ex
  }
  /** Its first folder opened (once: a failed opening is tried again by the person). */
  function begin(ex: Explorer): void {
    if (!ex.path && !ex.loading && !ex.error) void start(ex)
  }
  async function start(ex: Explorer, by: MovedBy = 'start'): Promise<void> {
    const live = newTurn(ex)
    const dir = await withConnection(ex, () => window.qa.ssh('startDir', ex.sessionId), live)
    if (!live()) return
    ex.loading = false
    if (dir) await go(ex, dir, by)
  }
  /**
   * Into a folder (its listing replaces the one shown only when it came — a failed one leaves it). The same folder
   * read again keeps what is picked and the name being typed; moved by the person — the terminal follows. An answer
   * that comes after a later move is dropped.
   */
  async function go(ex: Explorer, path: string, by: MovedBy = 'person'): Promise<void> {
    if (by === 'person') clearTimeout(following.get(ex.tabId))
    const live = newTurn(ex)
    const l = await withConnection(ex, () => window.qa.ssh('list', ex.sessionId, path), live)
    if (!live()) return
    ex.loading = false
    if (!l) return
    const same = l.path === ex.path
    // (thousands of entries, replaced as a whole: not watched one by one)
    ex.listing = markRaw(l)
    ex.path = l.path
    if (same) ex.selected = new Set(l.entries.filter((e) => ex.selected.has(e.path)).map((e) => e.path))
    else {
      ex.selected = new Set()
      ex.naming = undefined
    }
    if (by === 'person') tellTerminal(ex)
  }
  const refresh = (ex: Explorer) => (ex.path ? go(ex, ex.path, 'start') : start(ex))
  const up = (ex: Explorer) => go(ex, parentRemote(ex.path))
  const home = (ex: Explorer) => start(ex, 'person')

  /** The terminal taken to the explorer's folder (`cd`): only when they go together and nothing runs in it. */
  function tellTerminal(ex: Explorer): void {
    const s = shells.byId(ex.tabId)
    if (!ex.sync || !s?.ssh || !s.info.cwd || s.busy || s.info.cwd === ex.path) return
    window.qa.termWrite(ex.tabId, `${lineClearKey(s)}cd ${shellQuote(ex.path)}\r`)
  }
  /**
   * The terminal told its folder (a prompt): the explorer goes there; the same folder — read again (a command may
   * have changed it). Opened at the session's own folder — the terminal is taken there the first time instead.
   */
  function followTerminal(ex: Explorer, cwd: string): void {
    clearTimeout(following.get(ex.tabId))
    if (!ex.sync || !cwd) return
    // (a listing on its way: the latest folder is followed once it came)
    if (ex.loading) return void following.set(ex.tabId, setTimeout(() => followTerminal(ex, cwd), 300))
    if (ex.lead && ex.path) {
      ex.lead = false
      return tellTerminal(ex)
    }
    ex.lead = false
    void go(ex, cwd, 'terminal')
  }
  /** Going together switched on: the explorer goes to the terminal's folder. */
  function setSync(ex: Explorer, on: boolean): void {
    ex.sync = on
    const cwd = shells.byId(ex.tabId)?.info.cwd
    if (on && cwd) void go(ex, cwd, 'terminal')
  }

  // a file uploaded into a folder an explorer shows: that explorer reads its folder again (once for a batch)
  const seenDone = new Set<string>()
  const refreshSoon = new Map<string, ReturnType<typeof setTimeout>>()
  watch(useSshTransfers(), (list) => {
    for (const t of list) {
      if (t.state !== 'done' || t.dir !== 'up' || seenDone.has(t.id)) continue
      seenDone.add(t.id)
      for (const ex of explorers.values()) {
        if (ex.sessionId !== t.sessionId || !ex.path || !(t.to === ex.path || t.to.startsWith(ex.path === '/' ? '/' : `${ex.path}/`))) continue
        clearTimeout(refreshSoon.get(ex.tabId))
        refreshSoon.set(ex.tabId, setTimeout(() => void refresh(ex), 400))
      }
    }
  })

  /**
   * An entry opened: a folder (a link to one too) — gone into; a text file — the editor; any other file (binary, too
   * big) — brought over and opened by Windows.
   */
  async function open(ex: Explorer, e: RemoteEntry): Promise<void> {
    if (e.kind === 'dir' || e.toDir) return go(ex, e.path)
    const r = await withConnection(ex, () => editor.open(ex.sessionId, e))
    if (!r || r.ok || 'cancelled' in r) return
    // no right to read it: the same as root (sudo's password asked — its dialog is the person's yes)
    if (r.denied) return edit(ex, e, true)
    await openInWindows(ex, e)
  }
  /** A file brought over and opened by the program Windows has for it. */
  async function openInWindows(ex: Explorer, e: RemoteEntry): Promise<void> {
    await withConnection(ex, () => window.qa.ssh('open', ex.sessionId, e.path))
  }
  /** A file opened in the editor (`sudo` — as root; no right to read it — tried as root; said why when it cannot be). */
  async function edit(ex: Explorer, e: RemoteEntry, sudo = false): Promise<void> {
    const r = await withConnection(ex, () => editor.open(ex.sessionId, e, sudo))
    if (!r || r.ok || 'cancelled' in r) return
    if (r.denied && !sudo) return edit(ex, e, true)
    ex.error = r.reason
  }

  /** The entries picked (the one clicked when nothing is). */
  const picked = (ex: Explorer, e?: RemoteEntry) => {
    const list = ex.listing?.entries.filter((x) => ex.selected.has(x.path)) ?? []
    return list.length ? list : e ? [e] : []
  }
  function select(ex: Explorer, e: RemoteEntry, toggle: boolean): void {
    const next = new Set(toggle ? ex.selected : [])
    if (toggle && next.has(e.path)) next.delete(e.path)
    else next.add(e.path)
    ex.selected = next
  }

  /** The entries downloaded where the person chooses (one file — its name and folder, else — a folder). */
  async function download(ex: Explorer, list: RemoteEntry[]): Promise<void> {
    if (!list.length) return
    await withConnection(ex, () => window.qa.ssh('downloadAsk', ex.sessionId, list.map((e) => ({ path: e.path, dir: isDirEntry(e) }))))
  }
  async function upload(ex: Explorer, localPaths: string[]): Promise<void> {
    if (!localPaths.length || !ex.path) return
    await withConnection(ex, () => window.qa.ssh('upload', ex.sessionId, localPaths, ex.path))
  }
  async function pickUpload(ex: Explorer): Promise<void> {
    await upload(ex, await window.qa.ssh('pickFiles'))
  }
  /** Files dropped from Windows' Explorer onto the list. */
  function drop(ex: Explorer, ev: DragEvent): void {
    const paths = [...(ev.dataTransfer?.files ?? [])].map((f) => window.qa.pathForFile(f)).filter((p) => !!p)
    void upload(ex, paths)
  }

  function startNaming(ex: Explorer, kind: 'mkdir' | 'rename', entry?: RemoteEntry): void {
    ex.naming = { kind, entry, value: entry?.name ?? '' }
  }
  /** The name typed: the folder made / the entry renamed, the listing read again. */
  async function finishNaming(ex: Explorer): Promise<void> {
    const n = ex.naming
    const name = n?.value.trim()
    ex.naming = undefined
    if (!n || !name || !isEntryName(name) || name.includes('\\') || name === n.entry?.name) return
    const to = entryPath(ex.path, name)
    const ok = await withConnection(ex, () => (n.kind === 'mkdir' ? window.qa.ssh('mkdir', ex.sessionId, to) : window.qa.ssh('rename', ex.sessionId, n.entry!.path, to)).then(() => true))
    if (ok) await refresh(ex)
  }
  async function remove(ex: Explorer, list: RemoteEntry[]): Promise<void> {
    if (!list.length) return
    const what = list.length === 1 ? `«${list[0].name}»${list[0].kind === 'dir' ? ' со всем содержимым' : ''}` : `${list.length} элементов (папки — со всем содержимым)`
    if (!confirm(`Удалить на сервере ${what}?`)) return
    // (a big folder takes its time: shown as loading)
    newTurn(ex)
    let failed = ''
    for (const e of list) {
      if (await withConnection(ex, () => window.qa.ssh('remove', ex.sessionId, e.path).then(() => true))) continue
      failed = ex.error
      break
    }
    await refresh(ex)
    // why it stopped stays under the list read again
    if (failed) ex.error = failed
  }

  // a session's address changed: what its explorers show is another server's
  watch(sshSessions, (now, was) => {
    for (const ex of explorers.values()) {
      const [a, b] = [was, now].map((l) => l.find((s) => s.id === ex.sessionId))
      if (!a || !b || sameAddress(a, b)) continue
      newTurn(ex)
      Object.assign(ex, { path: '', listing: undefined, selected: new Set(), naming: undefined, loading: false, error: 'Адрес сессии изменён — обновите список' })
    }
  })

  /** A tab's panel gone: its explorer forgotten when the tab is closed (moved to the other pane — kept). */
  function forget(tabId: string): void {
    if (shells.byId(tabId)) return
    clearTimeout(following.get(tabId))
    clearTimeout(refreshSoon.get(tabId))
    for (const kept of [following, refreshSoon, turns, explorers]) kept.delete(tabId)
  }
  return { explorers, width, hidden, explorerOf, begin, go, refresh, up, home, followTerminal, setSync, open, openInWindows, edit, picked, select, download, upload, pickUpload, drop, startNaming, finishNaming, remove, forget }
}
