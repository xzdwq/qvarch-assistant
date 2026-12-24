import { reactive, shallowRef } from 'vue'
import { dispatchBrowserEvent } from '@shared/browser'
import type { BackgroundState } from '@shared/extensions/api'
import type { ExtControl } from '@shared/extensions/controls'
import { rebaseDraft, type ExtensionDraft } from '@shared/extensions/draft'
import type { BrowserExtension, ControlPlace } from '@shared/extensions/model'
import type { HookStatus } from '@shared/hooks'

/**
 * The browser's extensions as the window knows them (one state for the side panel, the bookmarks bar and the tabs):
 * their list, their buttons, how their backgrounds are, the search's status — read once, then kept by main's news.
 */
export const extensions = shallowRef<BrowserExtension[]>([])
export const extControls = shallowRef<ExtControl[]>([])
export const extStates = shallowRef<Record<string, BackgroundState>>({})
export const searchStatus = shallowRef<HookStatus>({ paused: false, queued: 0, scanned: 0, skipped: 0, hits: 0 })
/** The extensions being edited, by id: what is typed outlives the panel hidden or switched (a deleted one's — gone). */
export const extDrafts = reactive<Record<string, ExtensionDraft>>({})
/** The list as it is now; the drafts follow it (changed on the bar, by the AI): the parts not being edited are taken. */
function takeExtensions(l: BrowserExtension[]): void {
  extensions.value = l
  for (const [id, d] of Object.entries(extDrafts)) {
    const saved = l.find((x) => x.id === id)
    if (saved) rebaseDraft(d, saved)
    else delete extDrafts[id]
  }
}

let started = false
/** The state read and followed (once for the window's life; later calls — nothing). */
export function followExtensions(): void {
  if (started) return
  started = true
  void window.qa.extensions('list').then(takeExtensions)
  void window.qa.extensions('controls').then((l) => (extControls.value = l))
  void window.qa.extensions('states').then((s) => (extStates.value = s))
  void window.qa.extensions('searchStatus').then((s) => (searchStatus.value = s))
  window.qa.onBrowser((...e) =>
    dispatchBrowserEvent(
      {
        extensions: takeExtensions,
        extControls: (l) => (extControls.value = l),
        extStates: (s) => (extStates.value = s),
        searchStatus: (s) => (searchStatus.value = s),
      },
      ...e,
    ),
  )
}

/** A button clicked (`tabId` — the tab it stands on, or whose page put it). */
export function clickControl(c: ExtControl, tabId?: string): void {
  void window.qa.extensions('click', c.extId, c.id, c.tabId ?? tabId)
}
/** A value a button turns, changed by the wheel (drawn turned at once, before main's news). */
export function changeControl(c: ExtControl, value: number, tabId?: string): void {
  extControls.value = extControls.value.map((x) => (x === c ? { ...x, value } : x))
  void window.qa.extensions('change', c.extId, c.id, value, c.tabId ?? tabId)
}
/** An extension's site kept in the background shown as a tab. */
export function openKeptPage(extId: string): void {
  void window.qa.extensions('openPage', extId)
}
/** An extension's buttons on the bar folded into one / unfolded. */
export function foldExtension(extId: string, folded: boolean): void {
  void window.qa.extensions('put', { id: extId, folded })
}
/** A button put elsewhere by the person. */
export function placeControl(c: ExtControl, place: ControlPlace): void {
  void window.qa.extensions('place', c.extId, c.id, place)
}
