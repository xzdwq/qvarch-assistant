import { inject, provide, type InjectionKey } from 'vue'
import { addToGroup, dispatchBrowserEvent, groupOf, type BrowserEventTable, type PageKeyCommand } from '@shared/browser'
import { bLayout, onBrowserEvent, placeTab, startBrowser } from '../../lib/browser'
import { toggleDockByKey } from '../../lib/termDock'
import { focusArea } from '../../lib/appSplit'
import { areaOf, hasKeys } from '../../lib/views'
import { useAddressLine } from './useAddressLine'
import { useBookmarkDrag } from './useBookmarkDrag'
import { useBookmarks } from './useBookmarks'
import { useBrowserHistory } from './useBrowserHistory'
import { useBrowserTabs } from './useBrowserTabs'
import { useDeviceMode } from './useDeviceMode'
import { useFindInPage } from './useFindInPage'
import { usePageLayout } from './usePageLayout'
import { usePaneDrag } from './usePaneDrag'
import { useTabsPlace } from './useTabsPlace'
import { useTabStrip } from './useTabStrip'
import { usePasswords } from './usePasswords'
import { useRecordingPanel } from './useRecordingPanel'
import { useSidePanel } from './useSidePanel'
import { useSiteTools } from './useSiteTools'
import { useSwaggerSearch } from './useSwaggerSearch'

/** The browser's news the section itself handles (each one has its handler below — the compiler checks). */
type SectionEvent = 'opened' | 'pageFocus' | 'key' | 'login' | 'download' | 'recError' | 'deviceError' | 'pwAsk' | 'passwords' | 'history' | 'settings' | 'closed' | 'found' | 'folderDrag' | 'folderPick'

/**
 * Everything the Браузер section's parts share — its tabs and panes, the address lines, where the pages go, the
 * device mode, bookmarks, the side panel (the recording, Swagger), the history, passwords, a page's own tools — made
 * once by the section; the main process's news handled here.
 */
function createBrowserView(active: () => boolean, openHttp: (requestId: string) => void) {
  startBrowser()
  /** The section's own keys work: shown, and its area of a split window is the one last pressed in. */
  const keys = () => active() && hasKeys('browser')
  const tabs = useBrowserTabs({ active: keys, focusUrl: (pi) => address.focusUrl(pi) })
  const address = useAddressLine(tabs)
  const tabsPlace = useTabsPlace()
  const strip = useTabStrip({ ...tabs, inColumn: tabsPlace.inColumn })
  const paneDrag = usePaneDrag({ ...tabs, flow: tabsPlace.flow, heldOpen: strip.heldOpen, openGroupOf: strip.openGroupOf })
  const side = useSidePanel()
  const layout = usePageLayout({ ...tabs, active, recOpen: side.recOpen, recW: side.recW, tabsPlace: tabsPlace.place, tabsWidth: tabsPlace.width })
  const device = useDeviceMode(tabs)
  const bookmarks = useBookmarks({ ...tabs, active })
  const bookmarkDrag = useBookmarkDrag(bookmarks)
  const site = useSiteTools(tabs)
  const recording = useRecordingPanel({ recOpen: side.recOpen, openHttp })
  const swagger = useSwaggerSearch({ ...tabs, openHttp })
  const history = useBrowserHistory({ ...tabs, shown: () => side.panelShows('history'), toggle: () => side.togglePanel('history') })
  const passwords = usePasswords({ ...tabs, shown: () => side.panelShows('passwords'), show: () => side.showPanel('passwords'), hide: () => (side.recOpen.value = false) })
  const find = useFindInPage({ ...tabs, active: keys })

  /** A key pressed in a page that is the section's (by its name): what it does there. */
  const PAGE_KEYS: Record<PageKeyCommand, (id: string, pi: number) => void> = {
    newTab: (_id, pi) => void tabs.newTab(pi),
    closeTab: (id) => tabs.closeTab(id),
    reopenTab: () => void tabs.reopenTab(),
    terminal: () => toggleDockByKey(),
    focusUrl: (_id, pi) => void address.focusUrl(pi),
    bookmark: (id) => bookmarks.toggleStar(id),
    device: (id) => device.toggleDevice(id),
    history: () => history.openHistory(),
    find: (_id, pi) => void find.openFind(pi),
  }
  /** The browser's news the section handles, by name (the tabs, the recording, bookmarks — lib/browser keeps those). */
  const EVENTS: BrowserEventTable<SectionEvent> = {
    // a page opened one (target=_blank): next to it, in its pane
    opened: ({ id, opener }) => {
      const pi = tabs.paneOf(opener)
      placeTab(pi < 0 ? bLayout.cur : pi, id, opener)
      // opened from a grouped tab — into its group, as in any browser
      const p = bLayout.panes[pi]
      const g = p && groupOf(p, opener)
      if (g) addToGroup(p, id, g.id)
    },
    // a page took the focus (a click on it): the address line let go — its selection with it
    // a page pressed: the address line let go, and — as a press anywhere outside them — the popovers close
    pageFocus: () => {
      // (a page pressed is a press in the section's area: its keys work)
      focusArea(areaOf('browser'))
      address.leaveLine()
      window.dispatchEvent(new PointerEvent('pointerdown'))
    },
    key: ({ id, key }) => PAGE_KEYS[key]?.(id, Math.max(0, tabs.paneOf(id))),
    login: (p) => (site.login.value = { ...p, user: '', pass: '' }),
    download: (p) => (site.download.value = p),
    recError: (p) => (recording.recError.value = p),
    // (a device mode that did not come on: told where the recording's errors are)
    deviceError: (p) => (recording.recError.value = p),
    pwAsk: (p) => (passwords.pwAsk.value = p),
    passwords: (p) => (passwords.passwords.value = p),
    history: () => side.panelShows('history') && void history.loadHistory(),
    settings: (p) => (history.bSettings.value = p),
    closed: (p) => (history.closed.value = p),
    found: (p) => find.onFound(p),
    folderDrag: (p) => bookmarkDrag.onFolderDrag(p),
    folderPick: (p) => bookmarks.runFolderPick(p),
  }
  onBrowserEvent((...e) => dispatchBrowserEvent(EVENTS, ...e))
  return { tabs, tabsPlace, strip, address, paneDrag, side, layout, device, bookmarks, bookmarkDrag, site, recording, swagger, history, passwords, find }
}
export type BrowserView = ReturnType<typeof createBrowserView>
const BROWSER_VIEW: InjectionKey<BrowserView> = Symbol('browserView')

/** The Браузер section's shared state, made by the section and given to its parts. */
export function provideBrowserView(active: () => boolean, openHttp: (requestId: string) => void): BrowserView {
  const view = createBrowserView(active, openHttp)
  provide(BROWSER_VIEW, view)
  return view
}
/** The Браузер section's shared state, inside one of its parts. */
export function useBrowserView(): BrowserView {
  const view = inject(BROWSER_VIEW)
  if (!view) throw new Error('useBrowserView: outside the Браузер section')
  return view
}
