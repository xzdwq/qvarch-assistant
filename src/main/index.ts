import { app, desktopCapturer, dialog, globalShortcut, Menu, session } from 'electron'
import { randomUUID } from 'node:crypto'
import { syncMeetings } from '../shared/outlook'
import { dayKey, dayStart, shiftDay } from '../shared/timeline'
import type { DayData } from '../shared/types'
import { AppContext } from './app/appContext'
import { registerAppIpc } from './ipc/appIpc'
import { applyAppEnv } from './app/appEnvironment'
import { registerIslandChatIpc } from './ipc/islandChatIpc'
import { registerBrowserIpc } from './ipc/browserIpc'
import { registerPopLayerIpc } from './ipc/popLayerIpc'
import { registerFilesIpc } from './ipc/filesIpc'
import { registerPdfIpc } from './ipc/pdfIpc'
import { registerHistoryIpc } from './ipc/historyIpc'
import { registerIntegrationsIpc } from './ipc/integrationsIpc'
import { registerMcpIpc } from './ipc/mcpIpc'
import { makeCronSchedule, registerCronIpc } from './ipc/cronIpc'
import { registerAgentIpc } from './ipc/agentIpc'
import { registerNotebookIpc } from './ipc/notebookIpc'
import { registerSafeIpc } from './ipc/safeIpc'
import { registerReleaseIpc } from './ipc/releaseIpc'
import { registerRunnersIpc } from './ipc/runnersIpc'
import { registerTabletIpc } from './ipc/tabletIpc'
import { registerToolsIpc } from './ipc/toolsIpc'
import { registerTrackerIpc } from './ipc/trackerIpc'
import { Recording } from './tracker/recording'
import { registerVoiceIpc } from './ipc/voiceIpc'
import { registerDictationIpc } from './ipc/dictationIpc'
import { registerSearchIpc } from './ipc/searchIpc'
import { WindowKeys } from './app/windowKeys'
import { Jira } from './jira'
import { Outlook } from './outlook'
import { Probe } from './probe'
import { Store } from './store'
import { AppGraph } from './things/appGraph'
import { FEATURE_GRAPH } from '../renderer/src/app/search/features/appFeatures'
import { THING_SOURCES } from './things/sources'
import { ThingIndexer } from './things/thingIndexer'
import { Tracker } from './tracker'
import { Transport } from './transport/transport'
import { Activity } from './tracker/activity'
import { Reminders } from './tracker/reminders'
import { Series } from './tracker/series'
import { Vault } from './vault'
import { Voice } from './voice/voice'
import { fixShortcuts, setAppIdentity } from './app/startMenu'
import { Island } from './windows'
import { sweepRunTemp } from './process/runTemp'
import { flushLaterWrites } from './laterWrite'
import { FileUnreadable } from './fsAtomic'
import { applyStartOptions } from './browser/processOptions'
import { allowDevToolsPasting } from './browser/devtoolsPaste'
import { join } from 'node:path'
import { DayEventsWatch } from './tracker/dayEventsWatch'
import { ActivityLog } from './tracker/activityLog'

/**
 * The main process's composition root: the services made and wired, the window calls registered (src/main/ipc —
 * a module per context), the app's lifecycle. Nothing else lives here.
 */
const ISLAND_HOTKEY = 'Control+Alt+Space'
/** After the main window is up: the hidden island made this much later, the integrations' first sync — this. */
const ISLAND_DELAY_MS = 3_000
const SYNC_DELAY_MS = 15_000
/** The main window never ready (its page broken): what waits for it starts anyway this much later. */
const WINDOW_UP_LIMIT_MS = 20_000

// development pictures of the windows (see dev/snap/runSnap.ts): on a copy of the data, nothing shown, nothing tracked
const SNAP = process.env.QA_SNAP && process.env.QA_SNAP_HOME ? process.env.QA_SNAP : undefined
if (SNAP) app.setPath('userData', process.env.QA_SNAP_HOME!)
// another profile on the same computer — its own data and key, another device to the server («… --profile=2»)
const PROFILE = process.argv.find((a) => a.startsWith('--profile='))?.slice('--profile='.length).replace(/[^\w-]/g, '')
if (PROFILE && !SNAP) app.setPath('userData', `${app.getPath('userData')}-${PROFILE}`)
// a second copy goes at once: it must not open the database, the MCP port or the bridge file the first one holds
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}
setAppIdentity()
// the browser's Chromium switches and pages' sandbox — before the app is ready (the data folder is known by now)
applyStartOptions(join(app.getPath('userData'), 'data'))
allowDevToolsPasting()

const ctx = new AppContext()
ctx.mainDir = __dirname
let stopRuns: ((reason: string) => void) | undefined
/** The app's own timers (stopped before the database closes: a late tick would write to a closed one). */
const ticks: Array<ReturnType<typeof setInterval>> = []
/** Done once the main window is shown (the app started hidden — at once): the work the start can put off waits for it. */
let windowUp!: () => void
const started = new Promise<void>((ok) => (windowUp = ok))

app.on('second-instance', () => ctx.windows.showMain())

app.whenReady().then(() => {
  fixShortcuts()
  // the run processes' temp folders an earlier run of the app could not take away (it was killed): listed now,
  // removed once the window is up
  void sweepRunTemp({ after: started })
  // no application menu: Electron's default one (hidden behind our title bar) still owns Ctrl+Z / Ctrl+Y (its
  // "Edit → Undo" — the page never sees the key, a board can't undo) and Ctrl+= / Ctrl+- (Chromium's page zoom,
  // shared with the island). Text fields keep their own undo, copy and paste.
  Menu.setApplicationMenu(null)
  const activity = makeServices()
  // the settings' environment and proxy — before the first page or request
  void applyAppEnv(ctx.store.cfg.env)
  // recording a call: the system sound (loopback — the other side) comes with a screen capture request
  session.defaultSession.setDisplayMediaRequestHandler(
    (_req, callback) => {
      void desktopCapturer.getSources({ types: ['screen'] }).then((sources) => callback({ video: sources[0], audio: 'loopback' }))
    },
    { useSystemPicker: false },
  )
  registerIpc(activity)
  makeAppGraph()
  if (SNAP) {
    Island.hidden = true
    ctx.windows.makeMain()
    ctx.windows.createIsland()
    ctx.things?.start()
    // a broken steps file must not leave the app hanging
    // (loaded only here: the tool is never part of a normal start)
    import('./dev/snap/runSnap')
      .then(({ runSnap }) => runSnap(SNAP, ctx.windows.main!, ctx.windows.island?.win))
      .catch((e) => (console.error('snap:', e), app.exit(1)))
    return
  }
  ctx.tracker.start()
  ctx.recording.start()
  ctx.transport.configure()
  ctx.probe.setTitles(ctx.store.cfg.captureTitles)
  ctx.probe.setKeys(ctx.store.cfg.countKeys)
  ctx.probe.start()
  ctx.tablet?.start()
  ctx.windows.createTray()
  if (!process.argv.includes('--hidden')) ctx.windows.showMain()
  whenWindowUp()
  void started.then(startDeferred)
  ctx.windows.applyAutoStart()
  globalShortcut.register(ISLAND_HOTKEY, () => ctx.windows.focusIsland())
  // persist activity regularly even without heartbeats
  ticks.push(setInterval(() => ctx.store.flush(), 10_000))
  const reminders = new Reminders(ctx)
  ticks.push(
    setInterval(() => {
      reminders.check()
      ctx.broadcast()
    }, 20_000),
  )
}).catch((e) => {
  if (!(e instanceof FileUnreadable)) throw e
  // the settings cannot be read now: not started with the defaults in their place — said why
  dialog.showErrorBox('Qvarch Assistant не запустился', e.message)
  app.exit(1)
})

/** `started` done when the main window shows (its own show runs first), at once when there is none to wait for. */
function whenWindowUp(): void {
  const main = ctx.windows.main
  if (!main || main.isDestroyed() || main.isVisible()) return windowUp()
  main.once('ready-to-show', windowUp)
  setTimeout(windowUp, WINDOW_UP_LIMIT_MS).unref()
}

/**
 * What the start puts off until the window is up (it would compete with the window's first paint): the old activity
 * pruned, the island made closed (the tray / the hotkey open it; made at once when asked before), the integrations'
 * first sync (Outlook's — a PowerShell process).
 */
function startDeferred(): void {
  if (ctx.windows.quitting) return
  ctx.things?.start()
  ctx.activityLog?.prune()
  ticks.push(
    setTimeout(() => {
      if (!ctx.windows.island || ctx.windows.island.win.isDestroyed()) ctx.windows.createIsland(false)
    }, ISLAND_DELAY_MS),
  )
  ticks.push(
    setTimeout(() => {
      ctx.jira.start()
      ctx.outlook.start()
    }, SYNC_DELAY_MS),
  )
}

/** The services: the store, the tracker and the input probe, the integrations, the notebook, the voice; the activity tracker. */
function makeServices(): Activity {
  const store = (ctx.store = new Store())
  ctx.activityLog = new ActivityLog(join(store.root, 'activity.db'), (s) => store.cfg.activityLog[s])
  ctx.tracker =new Tracker(store, () => ctx.broadcast())
  new DayEventsWatch(store, (msg) => ctx.emitToMain('onDayEvents', msg))
  ctx.recording = new Recording(ctx)
  const activity = new Activity(ctx)
  ctx.probe = new Probe(
    store.cfg.sampleIntervalMs,
    (s) => {
      const settings = store.cfg
      ctx.tracker.onSample(s, settings.sampleIntervalMs, settings.captureTitles)
      if (settings.countKeys && s.pid !== process.pid) activity.countSwitch(s.proc)
      activity.autoLunch()
    },
    (times, mousePx) => activity.onInput(times, mousePx),
  )
  ctx.jira = new Jira(store.root, () => store.cfg.jira, (s) => ctx.emitToAll('onJira', s))
  ctx.outlook = new Outlook(
    store.root,
    () => store.cfg.outlook,
    (s) => ctx.emitToAll('onOutlook', s),
    (events, from, to) => {
      // every day of the synced window follows Outlook
      const days: DayData[] = []
      for (let day = dayKey(from); dayStart(day) < to; day = shiftDay(day, 1)) days.push(store.day(day))
      for (const day of syncMeetings(days, events, store.cfg.kinds, randomUUID)) store.markDirty(day)
      store.flush()
      ctx.broadcast()
    },
    (inCall) => ctx.tracker.setPresenceCall(inCall),
  )
  ctx.vault = new Vault(store.root, { onChange: (paths) => ctx.emitToMain('onVault', paths), onMedia: (rels) => ctx.emitToMain('onVaultMedia', rels) })
  ctx.vault.watch()
  // after the vault: the chats get their documents in the notebook
  ctx.transport = new Transport(ctx)
  // the notes' search reads a shared note's metadata where its states are kept
  ctx.vault.sharedMeta = (doc) => ctx.transport.states.aiOf(doc)
  ctx.voice = new Voice(store.root, () => store.cfg.voice, (s) => ctx.emitToAll('onVoice', s), (file) => ctx.script(file))
  return activity
}

/** Every window call registered, a module per context (the order: the services a later one uses come first). */
function registerIpc(activity: Activity): void {
  registerTrackerIpc(ctx, new Series(ctx))
  registerHistoryIpc(ctx, activity)
  registerReleaseIpc(ctx)
  registerTabletIpc(ctx)
  registerFilesIpc(ctx)
  registerPdfIpc()
  registerVoiceIpc(ctx)
  const keys = new WindowKeys(ctx)
  registerDictationIpc(ctx, keys)
  registerSearchIpc(ctx, keys)
  registerIntegrationsIpc(ctx)
  registerToolsIpc(ctx)
  registerBrowserIpc(ctx)
  registerPopLayerIpc(ctx)
  registerAppIpc(ctx)
  registerIslandChatIpc(ctx)
  registerNotebookIpc(ctx)
  registerSafeIpc(ctx)
  stopRuns = registerRunnersIpc(ctx)
  const crons = makeCronSchedule(ctx)
  const host = registerMcpIpc(ctx, crons)
  registerCronIpc(ctx, crons, host)
  registerAgentIpc(ctx, host)
}

/** The app-wide search over the notebook and everything the services above keep. */
function makeAppGraph(): void {
  const { index } = ctx.vault
  const things = (ctx.things = new ThingIndexer(() => index.things, THING_SOURCES, ctx))
  ctx.graph = new AppGraph({ index: () => index.indexed(), files: () => ctx.vault.filePaths(), flush: () => things.flush(), behind: () => index.behind || things.behind, features: FEATURE_GRAPH })
}

// closing windows keeps the tracker alive in the tray
app.on('window-all-closed', () => undefined)

let shutDownDone = false
/** Everything stopped and saved, once: on quitting, or as Windows ends the session (no before-quit comes then). */
function shutDown(): void {
  if (shutDownDone) return
  shutDownDone = true
  ctx.windows.quitting = true
  // first what is not saved yet: Windows does not wait long for the rest
  flushLaterWrites()
  try {
    ctx.store?.flush()
  } catch (e) {
    // (the days are tried once more at the end)
    console.error('[quit] the days could not be saved', e)
  }
  // the runs and queries going on: stopped (a query — cancelled on its server, its connection closed)
  stopRuns?.('Приложение закрывается')
  ctx.sqlStore?.stopAll()
  globalShortcut.unregisterAll()
  ctx.probe?.stop()
  ctx.tablet?.stop()
  // the recordings: their ends caught up once more (one the app stays closed through ends there on the next start)
  ctx.recording?.stop()
  ctx.tracker?.stop()
  ctx.jira?.stop()
  ctx.outlook?.stop()
  ctx.transport?.stop()
  ctx.voice?.stop()
  // (before the notebook: its index is in the notebook's file)
  ctx.things?.close()
  ctx.vault?.stop()
  ctx.terminals?.killAll()
  ctx.ssh?.stop()
  ctx.browser?.closeAll()
  ctx.clipLog?.flush()
  // what services were about to write (hooks, the API map, «Проверка»…) — written now
  flushLaterWrites()
  // (the put-off starts too: clearInterval takes a timeout as well)
  for (const t of ticks) clearInterval(t)
  ctx.activityLog?.close()
  ctx.store?.close()
}
app.on('before-quit', shutDown)
// (any window: the app started hidden has no main one yet)
app.on('browser-window-created', (_e, win) => win.on('session-end', shutDown))
