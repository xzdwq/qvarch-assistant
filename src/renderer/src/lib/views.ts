import { ref, watch } from 'vue'
import { mainAfterSplit } from '@shared/appSplit'
import { APP_SECTION_LABEL, isAppSection, type AppSection } from '@shared/appSections'
import { headerIds, placeOf } from '@shared/places'
import { focusArea, focusedArea, split, type Area } from './appSplit'
import type { UiPrefs } from '@shared/types'
import { todayKey } from './today'
import { readStoredText, writeStoredText } from './storedRef'

/** The bar's sections of the main window, in the default menu order. */
const BAR_SECTIONS = [
  { id: 'work', icon: 'checkSquare', label: APP_SECTION_LABEL.work },
  { id: 'notebook', icon: 'notebook', label: APP_SECTION_LABEL.notebook },
  { id: 'release', icon: 'branch', label: APP_SECTION_LABEL.release },
  { id: 'browser', icon: 'globe', label: APP_SECTION_LABEL.browser },
  { id: 'http', icon: 'api', label: APP_SECTION_LABEL.http },
  { id: 'terminal', icon: 'terminal', label: APP_SECTION_LABEL.terminal },
  { id: 'tools', icon: 'wrench', label: APP_SECTION_LABEL.tools },
] as const satisfies ReadonlyArray<{ id: Exclude<AppSection, 'settings'>; icon: string; label: string }>
export type BarView = (typeof BAR_SECTIONS)[number]['id']
/** A section of the main window (the settings — by their own button, not on the bar). */
export type View = AppSection
export interface Section {
  id: BarView
  icon: string
  label: string
}
export const VIEWS: readonly Section[] = BAR_SECTIONS
const VIEW_IDS = VIEWS.map((v) => v.id)
const isView = (id: string): id is View => isAppSection(id)
/** A bar section's icon and label (its item in «Инструменты» shows the same). */
export function sectionLook(id: BarView): Pick<Section, 'icon' | 'label'> {
  const { icon, label } = VIEWS.find((v) => v.id === id)!
  return { icon, label }
}

/** The bar's sections in the user's order (the ones moved into «Инструменты» left out). */
export function orderedViews(menu: UiPrefs['menu'] | undefined): readonly Section[] {
  if (!menu) return VIEWS
  return headerIds(menu, VIEW_IDS).map((id) => VIEWS.find((v) => v.id === id)!)
}

// ---------- where the window is: a section on the bar, or a tool / a section inside «Инструменты» ----------
/** The section shown. */
export const view = ref<View>('work')
const TOOL_KEY = 'qa.tools.sel'
/** What «Инструменты» shows (a tool, or a section moved there). */
export const toolSel = ref<string>(readStoredText(TOOL_KEY) || 'diff')
/** The menu as the settings say (set by the window once they are loaded). */
let menuNow: UiPrefs['menu'] | undefined
/** The menu set (the settings loaded / changed): a split section no longer on the bar leaves the split. */
export function setMenu(m: UiPrefs['menu'] | undefined): void {
  menuNow = m
  if (split.section && !orderedViews(m).some((v) => v.id === split.section)) closeSplit()
  keepApart()
}

/**
 * The sections kept once opened (their state lives on: pages, shells, notes): moved between the areas, never made
 * twice; the others are made where they are shown.
 */
export const KEPT_SECTIONS = ['notebook', 'browser', 'terminal', 'tools'] as const
export type KeptSection = (typeof KEPT_SECTIONS)[number]
export const isKept = (id: string): id is KeptSection => (KEPT_SECTIONS as readonly string[]).includes(id)
/** The sections whose screen grows with its content: the main area scrolls them (the others fill it, scroll inside). */
const PAGE_SECTIONS = ['work', 'settings'] as const satisfies readonly View[]
export const scrollsAsPage = (id: View): boolean => (PAGE_SECTIONS as readonly View[]).includes(id)

/** The section the main area showed before the current one (shown again when the current one goes into the split). */
let mainBefore: View | undefined
watch(view, (_v, old) => (mainBefore = old))
/** The bar's sections shown (not hidden), in order. */
const barIds = (): string[] => orderedViews(menuNow).map((v) => v.id).filter((id) => !menuNow?.hidden.includes(id))
/** The main area never shows the split's section: it shows another one then. */
function keepApart(): void {
  if (split.section && view.value === split.section) view.value = (mainAfterSplit(split.section, mainBefore, barIds()) as View | undefined) ?? 'settings'
}
/** A section shown in the main area — one in the split is on screen already: its area takes the keyboard instead. */
function showMain(id: View): void {
  if (id === split.section) return focusArea('split')
  view.value = id
  focusArea('main')
}

/** A section (or a tool) opened wherever it stands: on the bar — itself; in «Инструменты» — there; an unknown id — nothing. */
export function openPlace(id: string): void {
  if (menuNow && placeOf(menuNow, id) === 'tools') {
    toolSel.value = id
    writeStoredText(TOOL_KEY, id)
    showMain('tools')
  } else if (isView(id)) showMain(id)
}

// ---------- the split: one section of the bar in an area of its own (shared/appSplit) ----------
/** A section into the split (one there before goes back); the main area shows another one if it showed this one. */
export function toSplit(id: BarView): void {
  if (split.section === id) return
  split.section = id
  keepApart()
  focusArea('split')
}
/** The split closed: its section goes back (shown only when the main area is switched to it). */
export function closeSplit(): void {
  split.section = null
  focusArea('main')
}
/** The split's section and the main area's change places (not the settings: they are not a section of the bar). */
export function swapSplit(): void {
  const s = split.section
  if (!s || view.value === 'settings' || !isView(s)) return
  split.section = view.value
  view.value = s
}
/** Where a section (or a tool) is shown: in the split's area (itself, or «Инструменты» it stands in), else the main one. */
export function areaOf(id: string): Area {
  const bar = menuNow && placeOf(menuNow, id) === 'tools' ? 'tools' : id
  return bar === split.section ? 'split' : 'main'
}

/** A day (and a block on it) asked to be shown — Моя работа opens it; `n` tells a repeated ask apart. */
export const dayFocus = ref<{ day: string; entryId?: string; n: number }>()
let focusN = 0
/** A day (today when empty) shown in Моя работа, a block on it picked. */
export function openDay(day: string, entryId?: string): void {
  dayFocus.value = { day: day || todayKey.value, entryId, n: ++focusN }
  openPlace('work')
}
/** A section of the bar on screen: in the main area or in the split's. */
export const onScreen = (id: string) => view.value === id || split.section === id
/** A section (or a tool) on the screen now — in either area, or picked in «Инструменты» shown in either. */
export const isShown = (id: string) => onScreen(id) || (onScreen('tools') && toolSel.value === id)
/**
 * A section's own keys work: it is on screen and, while the window is split, its area is the one last pressed in (a
 * Ctrl+W in the notes never closes a browser tab beside them).
 */
export const hasKeys = (id: string) => isShown(id) && (!split.section || areaOf(id) === focusedArea.value)

/**
 * Scenarios run in the Браузер's tab: the Браузер shown while any goes; the last one over — the window back where
 * it was before the first (not if the person went elsewhere meanwhile, nor if it was the Браузер already).
 */
let runsShown = 0
let runBack: string | undefined
export function showForRun(run: 'start' | 'end'): void {
  if (run === 'start') {
    if (!runsShown++) runBack = isShown('browser') ? undefined : view.value === 'tools' ? toolSel.value : view.value
    openPlace('browser')
    return
  }
  runsShown = Math.max(0, runsShown - 1)
  if (runsShown) return
  const back = runBack
  runBack = undefined
  if (back && isShown('browser')) openPlace(back)
}

/** A request of the HTTP collection picked there (shown when HTTP is, the section left as it is). */
export function pickHttp(requestId: string): void {
  writeStoredText('qa.http.sel', requestId)
  // (HTTP may be on screen already — kept in «Инструменты»: it picks the request itself)
  window.dispatchEvent(new CustomEvent('qa:http-select', { detail: requestId }))
}
/** A request of the HTTP collection shown (a chain recorded in the browser, a Swagger import): picked there, HTTP opened. */
export function openHttp(requestId: string): void {
  pickHttp(requestId)
  openPlace('http')
}
