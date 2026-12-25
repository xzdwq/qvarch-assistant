import { computed, nextTick, reactive, ref, watch } from 'vue'
import { remoteError } from '@shared/remoteError'
import { cleanSafePrefs, DEFAULT_SAFE, type SafeDoc, type SafePinChoice } from '@shared/safe/safe'
import { safeIdOf, safeImageOf, safePath } from '@shared/safe/safePath'
import { imageEmbed, imageEmbedOf } from '@shared/vault'
import { flushRuns, forgetRuns, noteRunsGoing, stopNoteRuns } from '@nb/engine'
import { loadedNoteRun } from '@nb/engine/runStore'
import { forgetSafeImages, readImageBytes } from './mediaFollow'
import { onSaveAll, setSafeDocSource, type Doc } from './noteDocs'
import { closeTab, curPane, layout, openFile } from './paneLayout'
import { safeHasPin, safeList } from './safeTitles'

/**
 * The safe's documents in the window: the opened ones' texts (in memory only, saved encrypted as one types), locked by
 * hand, with their tab closed, when nobody works in them for a while, when Windows is locked. They are no notes: not
 * in `docs`, not in the tree — nothing that works with notes meets them; their own components find them by their path.
 */
export interface OpenSafeDoc extends Doc {
  /** Being locked: nothing is typed any more, what its blocks' fields hold is written into the text. */
  closing: boolean
}
const opened = reactive(new Map<string, OpenSafeDoc>())
export const openSafeDoc = (id: string): OpenSafeDoc | undefined => opened.get(id)
setSafeDocSource({
  of: (path) => opened.get(safeIdOf(path)!),
  setText: (path, text) => setSafeText(safeIdOf(path)!, text),
})

const SAVE_MS = 350
/** A save the disk refused is tried again after this. */
const RETRY_MS = 5_000
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()
const saving = new Map<string, Promise<boolean>>()

export async function loadSafe(): Promise<void> {
  const s = await window.qa.safeList()
  safeList.value = s.docs
  safeHasPin.value = s.hasPin
}
const listed = (d: SafeDoc) => void (safeList.value = safeList.value.map((x) => (x.id === d.id ? d : x)))

// ---------- typed and saved ----------
function saveLater(id: string, wait = SAVE_MS): void {
  clearTimeout(saveTimers.get(id))
  saveTimers.set(id, setTimeout(() => void saveSafe(id), wait))
}
export function setSafeText(id: string, text: string): void {
  const d = opened.get(id)
  if (!d || d.text === text) return
  d.text = text
  saveLater(id)
}
/** Everything typed is on the disk (false — it could not be written; tried again later). One save at a time. */
function saveSafe(id: string): Promise<boolean> {
  clearTimeout(saveTimers.get(id))
  const next = (saving.get(id) ?? Promise.resolve(true)).then(() => writeSafe(id))
  saving.set(id, next)
  return next
}
async function writeSafe(id: string): Promise<boolean> {
  const d = opened.get(id)
  if (!d) return true
  try {
    await adoptImages(id, d)
    while (d.text !== d.saved) {
      const text = d.text
      listed(await window.qa.safeSave(id, text))
      d.saved = text
    }
    d.error = undefined
    return true
  } catch (e) {
    d.error = `Не сохранено: ${remoteError(e)}`
    saveLater(id, RETRY_MS)
    return false
  }
}
onSaveAll(async () => void (await Promise.all([...opened.keys()].map(saveSafe))))

/** Pictures of other notes that could not be read (their lines stay as they are, not asked for again). */
const notTaken = new Set<string>()
/** A picture's line pasted from a note (from another document): the picture is kept here too, encrypted. */
async function adoptImages(id: string, d: OpenSafeDoc): Promise<void> {
  const foreign = new Set(d.text.split('\n').flatMap((l) => imageEmbedOf(l)?.rel ?? []).filter((rel) => safeImageOf(rel)?.id !== id && !notTaken.has(rel)))
  for (const rel of foreign) {
    const own = await readImageBytes(rel)
      .then((bytes) => window.qa.safeSaveImage(id, bytes))
      .catch(() => void notTaken.add(rel))
    if (!own) continue
    d.text = d.text
      .split('\n')
      .map((l) => {
        const pic = imageEmbedOf(l)
        return pic?.rel === rel ? imageEmbed(own, pic.width) : l
      })
      .join('\n')
  }
}

// ---------- opened and locked ----------
/** Opened by its PIN (a wrong one — thrown, as main says it). */
export async function unlockSafe(id: string, pin: string): Promise<void> {
  show(id, await window.qa.safeOpen(id, pin))
}
function show(id: string, text: string): void {
  // (its blocks may have asked for their results while it was locked: they are read now)
  forgetRuns(safePath(id))
  opened.set(id, { text, saved: text, loaded: true, closing: false })
  touchSafe(id)
}
/**
 * Saved, then forgotten here and in main: its text, its pictures, its blocks' results; what runs in it is stopped.
 * What the disk refuses is not thrown away: the document stays open, its error shown.
 */
export async function lockSafe(id: string): Promise<boolean> {
  const d = opened.get(id)
  if (!d) return true
  d.closing = true
  // (the blocks' fields give what is typed in them)
  await nextTick()
  if (!(await saveSafe(id))) {
    d.closing = false
    return false
  }
  // (typed while it was being saved)
  if (d.text !== d.saved) return lockSafe(id)
  const path = safePath(id)
  stopNoteRuns(path, d.text)
  await flushRuns()
  // (locked meanwhile by another call)
  if (opened.get(id) !== d) return true
  forget(id)
  await window.qa.safeLock(id)
  return true
}
function forget(id: string): void {
  opened.delete(id)
  forgetRuns(safePath(id))
  forgetSafeImages(id)
  for (const timers of [saveTimers, idleTimers]) {
    clearTimeout(timers.get(id))
    timers.delete(id)
  }
  saving.delete(id)
  lastWork.delete(id)
}
export const lockAllSafe = () => Promise.all([...opened.keys()].map(lockSafe))

// ---------- nobody works in it ----------
const idleMin = ref(DEFAULT_SAFE.idleMin)
export const safeIdleMin = computed(() => idleMin.value)
const lastWork = new Map<string, number>()
const idleTimers = new Map<string, ReturnType<typeof setTimeout>>()
/** The document is worked in (typed, scrolled, the mouse moved over it): its time starts anew. */
export function touchSafe(id: string): void {
  if (!opened.has(id)) return
  lastWork.set(id, Date.now())
  if (!idleTimers.has(id)) watchIdle(id)
}
/** One timer a document: it wakes when the time could be up, and sleeps on when there was work meanwhile. */
function watchIdle(id: string): void {
  clearTimeout(idleTimers.get(id))
  // (a block of it still running — that is work too)
  if (noteRunsGoing(loadedNoteRun(safePath(id)))) lastWork.set(id, Date.now())
  const left = (lastWork.get(id) ?? 0) + idleMin.value * 60_000 - Date.now()
  if (left > 0) return void idleTimers.set(id, setTimeout(() => watchIdle(id), left))
  idleTimers.delete(id)
  // (not saved — open still, tried again)
  void lockSafe(id).then((ok) => ok || idleTimers.set(id, setTimeout(() => watchIdle(id), RETRY_MS)))
}
const takePrefs = (p: Parameters<typeof cleanSafePrefs>[0]) => {
  idleMin.value = cleanSafePrefs(p).idleMin
  for (const id of opened.keys()) watchIdle(id)
}
void window.qa.getSettings().then((s) => takePrefs(s.safe))
window.qa.onSettings((s) => takePrefs(s.safe))
window.qa.onSafeLock(() => void lockAllSafe())

// ---------- the list: made, renamed, deleted; the PINs ----------
const isShown = (id: string) => layout.panes.some((p) => p.tabs.some((t) => t.path === safePath(id)))
/** An opened document is the one worked in (the current pane shows it). */
export const isSafeInFront = (): boolean => opened.has(safeIdOf(curPane()?.active) ?? '')
export const openSafeTab = (id: string, newPane = false) => openFile(safePath(id), { newPane })
export async function createSafeDoc(title: string, pin: SafePinChoice): Promise<void> {
  const d = await window.qa.safeCreate(title, pin)
  await loadSafe()
  show(d.id, '')
  openSafeTab(d.id)
}
export async function renameSafeDoc(id: string, title: string): Promise<void> {
  await window.qa.safeRename(id, title)
  await loadSafe()
}
/** An opened document's PIN: its own anew, or the safe's. */
export async function setSafePin(id: string, pin: SafePinChoice): Promise<void> {
  await window.qa.safeSetPin(id, pin)
  await loadSafe()
}
/** The safe's PIN set or changed (`current` — while documents open by it). */
export async function setCommonPin(pin: string, current?: string): Promise<void> {
  await window.qa.safeSetCommonPin(pin, current)
  await loadSafe()
}
function closeSafeTabs(gone: (id: string) => boolean): void {
  for (let i = layout.panes.length - 1; i >= 0; i--)
    for (const t of [...layout.panes[i].tabs]) {
      const id = safeIdOf(t.path)
      if (id && gone(id)) closeTab(i, t.path)
    }
}
export async function deleteSafeDoc(id: string): Promise<void> {
  // (its last typing goes with it into the recycle bin; one that cannot be saved is not deleted)
  if (!(await lockSafe(id))) throw new Error(opened.get(id)?.error || 'Документ не сохранён')
  await window.qa.safeDelete(id)
  closeSafeTabs((x) => x === id)
  await loadSafe()
}

/** The last tab of a document closed — it is locked. */
watch(
  () => [...opened.keys()].filter((id) => !isShown(id)),
  (left) => left.forEach((id) => void lockSafe(id)),
)

/** At the start: nothing is open (the window reloaded — main forgets too), the tabs of the deleted ones go. */
export async function startSafe(): Promise<void> {
  if (!opened.size) await window.qa.safeLock()
  await loadSafe()
  const here = new Set(safeList.value.map((d) => d.id))
  closeSafeTabs((id) => !here.has(id))
}
