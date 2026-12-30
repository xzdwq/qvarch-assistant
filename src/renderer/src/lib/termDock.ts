import { computed, nextTick, reactive, ref, shallowReactive, watch } from 'vue'
import { DOCK_H, dockShown, termPlaceOf, type TermDockState, type TermPlace } from '@shared/terminalDock'

/**
 * The bottom panel of the terminal and where the one terminal is (shared/terminalDock): the panel's state, its height
 * kept; the places register their boxes — the terminal is moved into the one it is shown in.
 */
const KEEP = 'qa.termDock'
function keptHeight(): number {
  try {
    const v = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as { h?: unknown }
    return typeof v.h === 'number' ? v.h : DOCK_H.start
  } catch {
    return DOCK_H.start
  }
}
export const termDock = reactive<TermDockState & { h: number }>({ open: false, asked: 'section', sectionShown: false, h: keptHeight() })
watch(
  () => termDock.h,
  () => {
    try {
      localStorage.setItem(KEEP, JSON.stringify({ h: Math.round(termDock.h) }))
    } catch {
      // kept for this run only
    }
  },
)

/** The panel on screen. */
export const dockOn = computed(() => dockShown(termDock))
/** The places' boxes (each registers its own while mounted). */
const slots = shallowReactive<Partial<Record<TermPlace, HTMLElement>>>({})
/** A place's box mounted (`el`) or gone (only that box — a newer one of the same place stays). */
export function termSlot(place: TermPlace, el: HTMLElement | undefined, gone?: HTMLElement): void {
  if (el) slots[place] = el
  else if (slots[place] === gone) delete slots[place]
}
/** The box the terminal is in now (its place not mounted — the panel's, hidden). */
export const termTarget = computed(() => slots[termPlaceOf(termDock)] ?? slots.dock)
/** Shown once — kept mounted from then on (its shells, its panes). */
export const termEver = ref(false)
watch([dockOn, () => termDock.sectionShown], ([d, s]) => (d || s) && (termEver.value = true))

/** The status line's button: the panel shown — hidden; else shown, the terminal moved into it. */
export function toggleDock(): void {
  if (dockOn.value) termDock.open = false
  else Object.assign(termDock, { open: true, asked: 'dock' })
}
/** The terminal on screen without taking the typing (an agent runs a command): the section shows it, else the panel. */
export function showDockQuietly(): void {
  if (!termDock.sectionShown && !dockOn.value) Object.assign(termDock, { open: true, asked: 'dock' })
}
/** The terminal on screen to be typed into: where it is shown already, else in the panel. */
export function openTerminal(): void {
  showDockQuietly()
  typeInTerminal()
}
/** The typing goes into the terminal (from a page of the Браузер the window's own document takes the focus back first). */
function typeInTerminal(): void {
  void nextTick(() =>
    requestAnimationFrame(() => {
      window.focus()
      termTarget.value?.querySelector<HTMLTextAreaElement>('textarea')?.focus()
    }),
  )
}
/** Ctrl+` — by the key's place (Ctrl+Ё in a Russian layout too), as in VS Code. */
const isTermKey = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; code: string }): boolean => (e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'Backquote'
/** The panel shown or hidden by its key; shown — the typing goes into the terminal. */
export function toggleDockByKey(): void {
  toggleDock()
  if (dockOn.value) typeInTerminal()
}
/** The key heard in the whole window, before anything in it (a shell, an editor) takes it. */
export function listenTermKey(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || !isTermKey(e)) return
    e.preventDefault()
    e.stopPropagation()
    toggleDockByKey()
  }
  window.addEventListener('keydown', onKey, true)
  return () => window.removeEventListener('keydown', onKey, true)
}
/** The section shows the terminal again (it was in the panel). */
export const showInSection = (): void => void (termDock.asked = 'section')
/** Its section came on screen (it is asked there: the panel closes) or went. */
export function setSectionShown(on: boolean): void {
  if (on && !termDock.sectionShown) Object.assign(termDock, { asked: 'section', open: false })
  termDock.sectionShown = on
}
