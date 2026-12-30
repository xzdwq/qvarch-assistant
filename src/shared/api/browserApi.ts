import type { PopFrame, PopInput, PopStyles } from '../popLayer'
import type { FolderMenuPick, FolderPopupData } from '../browser/bookmarkMenu'
import type { BookmarkPlace } from '../browser/bookmarkTree'
import type { BrowserApi, BrowserEventArgs } from '../browser'
import type { TestFilesApi } from '../testFiles'
import type { SqlApi } from '../sql'
import type { ExtensionsApi } from '../extensions/api'
import type { TableFileApi } from '../tableData'
import type { ValueFileApi } from '../valueFiles'

/** A rectangle of the window (px). */
/** A page's box in the window; `radius` — its corners rounded (it reaches a corner of a rounded block of the layout). */
type Rect = { x: number; y: number; w: number; h: number; radius?: number }

/** The Браузер section and the services called by method name (test files, SQL, extensions, table and value files). */
export interface QaBrowserApi {
  /** Браузер: a method of the pages' side (see BrowserApi). */
  browser<K extends keyof BrowserApi>(m: K, ...a: Parameters<BrowserApi[K]>): Promise<Awaited<ReturnType<BrowserApi[K]>>>
  /** The notebook's test files (see TestFilesApi). */
  files<K extends keyof TestFilesApi>(m: K, ...a: Parameters<TestFilesApi[K]>): Promise<Awaited<ReturnType<TestFilesApi[K]>>>
  /** «Базы данных»: the connections, a query run / explained / stopped, the notebook's queries (see SqlApi). */
  sql<K extends keyof SqlApi>(m: K, ...a: Parameters<SqlApi[K]>): Promise<Awaited<ReturnType<SqlApi[K]>>>
  /** The Браузер's extensions (by method name). */
  extensions<K extends keyof ExtensionsApi>(m: K, ...a: Parameters<ExtensionsApi[K]>): Promise<Awaited<ReturnType<ExtensionsApi[K]>>>
  /** Table files: rows saved as Excel / CSV, a table file read as a grid, the clipboard's table (see TableFileApi). */
  tableFile<K extends keyof TableFileApi>(m: K, ...a: Parameters<TableFileApi[K]>): Promise<Awaited<ReturnType<TableFileApi[K]>>>
  /** A note's value kept as a file each run (the «Сохранить в файл» block); its folder opened, chosen. */
  valueFile<K extends keyof ValueFileApi>(m: K, ...a: Parameters<ValueFileApi[K]>): Promise<Awaited<ReturnType<ValueFileApi[K]>>>
  /** Where the visible pages go (sent often — no answer). */
  browserLayout(rects: Array<Rect & { id: string; dev?: Rect; scale?: number }>): void
  /** The browser's news by name (BrowserEvents): tabs, rec, opened, key, login, open, download, bookmarks… */
  onBrowser(cb: (...e: BrowserEventArgs) => void): () => void
  /** A page opened in the Браузер section (shown). */
  browserOpen(url: string): void
  /**
   * The layer above the browser's pages (shared/popLayer) made ready while the pages are shown — its page loaded, the
   * window's styles in it — so the first popover over a page is drawn there at once.
   */
  popLayerPrepare(css: PopStyles): void
  /** The layer's own page: the window's styles, before any frame. */
  onPopLayerStyles(cb: (css: PopStyles) => void): () => void
  /** The popovers over the browser's pages shown in the layer above them, or none any more. */
  popLayerShow(frame: PopFrame): void
  popLayerHide(): void
  /** The layer pressed took the keyboard: given back to the window (true); the layer has none — false. */
  popLayerYields(): Promise<boolean>
  /** The layer's own page: the frame to show; what was done in it. */
  onPopLayerFrame(cb: (frame: PopFrame) => void): () => void
  popLayerInput(input: PopInput): void
  /** The window: what was done in the layer, to do on the popovers themselves. */
  onPopLayerInput(cb: (input: PopInput) => void): () => void
  /** A bookmark folder's popup window (main/browser/folderPopup), its own page: the folder to show. */
  onFolderPopup(cb: (data: FolderPopupData) => void): () => void
  /** The popup's page: its rows' size, drawn for the data of `seq` (the window is placed, then shown). */
  folderPopupSize(seq: number, w: number, h: number): void
  /** The popup's page: a pick (the popup closes); none — closed without one (Esc). */
  folderPopupPick(pick?: FolderMenuPick): void
  /** The popup's page: an item right-clicked (none — the empty place) in the folder `here` — its menu. */
  folderPopupItemMenu(id: string, here: string): void
  /** The popup's page: a bookmark dragged to a place (the popup stays, shown anew). */
  folderPopupMove(id: string, place: BookmarkPlace): void
  /**
   * The popup's page: a bookmark dragged out of it — the pointer's point on the screen (none — back inside), `drop` —
   * let go there (the bar under it takes the bookmark).
   */
  folderPopupDragOut(id: string, screen?: { x: number; y: number }, drop?: boolean): void
}
