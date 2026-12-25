import { reactive } from 'vue'
import type { SortMode } from '@shared/vaultTree'
import { doc, save } from './noteDocs'
import { isSafePath } from '@shared/safe/safePath'
import { isBoard } from '@shared/whiteboard'
import { isViewTab } from './viewTabs'
import { storeLater } from '@renderer/lib/storedRef'
import { PANEL_SIDES, ROW_SIDES, sideOr, type PanelSide, type RowSide } from '@shared/panelSides'

/**
 * The notebook's panes and tabs, and the screen's layout (the side's width and tab, the tree's open folders and
 * order, the text's scale) — remembered between runs.
 */
/** How a tab shows its note: edited, or only read (the reading mode). */
export const TAB_MODES = ['edit', 'read'] as const
export interface Tab {
  path: string
  mode: (typeof TAB_MODES)[number]
}
export interface Pane {
  id: string
  tabs: Tab[]
  active?: string
}
/** What the notes side shows: the tree, the search. */
export const SIDE_TABS = ['files', 'search'] as const
export type SideTab = (typeof SIDE_TABS)[number]
interface Layout {
  panes: Pane[]
  cur: number
  /** The first pane's share when split. */
  split: number
  /** Where the second pane stands beside the first one. */
  splitAt: PanelSide
  side: number
  /** The window's side the notes' side is on. */
  sideAt: RowSide
  open: string[]
  sideTab: SideTab
  /** The text's scale, % (Ctrl + wheel). */
  zoom: number
  sort: SortMode
  /** The tree shows only the notes of this tag (`a` — `a/b` too); none — all. */
  tag?: string
  /** The files panel is hidden. */
  sideHidden?: boolean
  /** The note's text over the whole width (margins at its sides), else a column of 820 px. */
  wide?: boolean
  /** The same for the safe's documents (their own). */
  safeWide?: boolean
  /** The note's minimap shown beside its text. */
  minimap?: boolean
  /** The note templates' panel at the note's left is hidden. */
  presetsHidden?: boolean
  /** The notebook was shown before: a note is opened by itself only the first time (all tabs closed — kept so). */
  shown?: boolean
}
const KEY = 'qa.nb'
function readLayout(): Layout {
  const def: Layout = { panes: [{ id: 'p1', tabs: [] }], cur: 0, split: 0.5, splitAt: 'right', side: 260, sideAt: 'left', open: [], sideTab: 'files', zoom: 100, sort: 'name' }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Layout> | null
    if (!v?.panes?.length) return def
    // (a layout kept from before: the notebook was shown — whatever version kept it)
    return { ...def, ...v, sideTab: SIDE_TABS.includes(v.sideTab as SideTab) ? v.sideTab! : 'files', splitAt: sideOr(PANEL_SIDES, v.splitAt, 'right'), sideAt: sideOr(ROW_SIDES, v.sideAt, 'left'), cur: Math.min(v.cur ?? 0, v.panes.length - 1), shown: true }
  } catch {
    return def
  }
}
export const layout = reactive<Layout>(readLayout())
storeLater(KEY, layout)

/** The text's width is chosen apart for the notes and for the safe's documents. */
const wideKey = (path: string | undefined) => (isSafePath(path) ? 'safeWide' : 'wide')
export const isWide = (path: string | undefined): boolean => !!layout[wideKey(path)]
export const toggleWide = (path: string | undefined): void => void (layout[wideKey(path)] = !isWide(path))
/** The text over the whole width as the styles take it (none — the column). */
export const wideStyle = (path: string): Record<string, string> => (isWide(path) ? { '--note-max': 'none', '--note-pad': '32px' } : {})
export const wideHint = (path: string | undefined): string => (isWide(path) ? 'Обычная ширина текста (820 px)' : 'Текст на всю ширину (с отступами по краям)')
export const curPane = () => layout.panes[layout.cur] ?? layout.panes[0]
const tabOf = (p: Pane | undefined, path: string | undefined) => p?.tabs.find((t) => t.path === path)
/** A note of a pane is in the reading mode (its tab's own: the same note in the other pane — its own way). */
export const isReadingTab = (p: Pane | undefined, path = p?.active): boolean => tabOf(p, path)?.mode === 'read'
/** The pane's active note: read ↔ edited (a board, a view — nothing). */
export function toggleReading(p: Pane | undefined): void {
  const t = tabOf(p, p?.active)
  if (t && !isBoard(t.path) && !isViewTab(t.path)) t.mode = t.mode === 'read' ? 'edit' : 'read'
}
const activePath = () => curPane()?.active
const newPaneId = () => `p${Date.now()}`

/** A note opened: in the current pane (or a given one, or a new one alongside), next to the active tab. */
export function openFile(path: string, opts: { pane?: number; newPane?: boolean } = {}): void {
  if (opts.newPane && layout.panes.length < 2) layout.panes.push({ id: newPaneId(), tabs: [] })
  const i = opts.newPane ? layout.panes.length - 1 : (opts.pane ?? layout.cur)
  const p = layout.panes[i]
  if (!p.tabs.some((t) => t.path === path)) {
    // next to the active tab
    const at = p.tabs.findIndex((t) => t.path === p.active)
    p.tabs.splice(at < 0 ? p.tabs.length : at + 1, 0, { path, mode: 'edit' })
  }
  p.active = path
  layout.cur = i
  // a view (the graph) is no file: nothing to read, no folders
  if (isViewTab(path)) return
  doc(path)
  // its folders open in the tree
  const parts = path.split('/')
  for (let k = 1; k < parts.length; k++) {
    const dir = parts.slice(0, k).join('/')
    if (!layout.open.includes(dir)) layout.open.push(dir)
  }
}
/** A tab closed (its text saved first); an empty second pane goes away. */
export function closeTab(pi: number, path: string): void {
  const p = layout.panes[pi]
  if (!p) return
  void save(path)
  const i = p.tabs.findIndex((t) => t.path === path)
  if (i < 0) return
  p.tabs.splice(i, 1)
  if (p.active === path) p.active = p.tabs[Math.min(i, p.tabs.length - 1)]?.path
  // an empty second pane goes away
  if (!p.tabs.length && layout.panes.length > 1) {
    layout.panes.splice(pi, 1)
    layout.cur = 0
  }
}
/** Every tab of a path (or of anything under a folder) closed. */
export function closeEverywhere(path: string): void {
  for (let i = layout.panes.length - 1; i >= 0; i--)
    for (const t of [...layout.panes[i].tabs]) if (t.path === path || t.path.startsWith(path + '/')) closeTab(i, t.path)
}
/** The active note in a second pane alongside, at the split's side (or the second pane closes). */
export function toggleSplit(): void {
  if (layout.panes.length > 1) {
    const [a, b] = layout.panes
    for (const t of b.tabs) if (!a.tabs.some((x) => x.path === t.path)) a.tabs.push(t)
    layout.panes.splice(1, 1)
    layout.cur = 0
    return
  }
  const path = activePath()
  layout.panes.push({ id: newPaneId(), tabs: path ? [{ path, mode: tabOf(curPane(), path)?.mode ?? 'edit' }] : [], active: path })
  layout.cur = 1
}
/** The second pane put at a side: the window split there (the active note in it), or the split moved there. */
export function splitAt(side: PanelSide): void {
  layout.splitAt = side
  if (layout.panes.length < 2) toggleSplit()
}
/** The active tab of a pane shows its linked file instead (a note ↔ its board), in the same place. */
export function swapTab(pi: number, to: string): void {
  const p = layout.panes[pi]
  if (!p?.active) return
  const from = p.active
  const i = p.tabs.findIndex((t) => t.path === from)
  if (p.tabs.some((t) => t.path === to)) p.tabs.splice(i, 1)
  else p.tabs[i] = { path: to, mode: 'edit' }
  p.active = to
  doc(to)
}
/** A tab dropped at the edge: the panes split there, the tab goes to the new pane. */
export function splitWith(fromPane: number, path: string, side: PanelSide): void {
  if (layout.panes.length > 1) return
  layout.splitAt = side
  layout.panes.push({ id: newPaneId(), tabs: [] as Tab[], active: undefined as string | undefined })
  moveTab(fromPane, path, 1, 0)
}
/** A tab dragged onto another place (in its pane or the other one). */
export function moveTab(fromPane: number, path: string, toPane: number, index: number): void {
  const a = layout.panes[fromPane]
  const b = layout.panes[toPane]
  if (!a || !b) return
  const i = a.tabs.findIndex((t) => t.path === path)
  if (i < 0) return
  const [tab] = a.tabs.splice(i, 1)
  if (a === b) b.tabs.splice(index > i ? index - 1 : index, 0, tab)
  else {
    const dup = b.tabs.findIndex((t) => t.path === path)
    if (dup >= 0) b.tabs.splice(dup, 1)
    b.tabs.splice(Math.min(index, b.tabs.length), 0, tab)
    if (a.active === path) a.active = a.tabs[Math.min(i, a.tabs.length - 1)]?.path
  }
  b.active = path
  layout.cur = toPane
  if (!a.tabs.length && layout.panes.length > 1 && a !== b) {
    layout.panes.splice(fromPane, 1)
    layout.cur = 0
  }
}
