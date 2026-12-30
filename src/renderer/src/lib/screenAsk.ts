import { onActivated, onDeactivated, ref, shallowRef, watch } from 'vue'

/**
 * Something asked of a screen from elsewhere (a settings page, a panel of the browser): the screen takes it once — now
 * if it is there, else when it is first made (or shown again: one kept hidden takes nothing — another one may stand on
 * screen, the section moved between the bar and «Инструменты»). The section is not switched here.
 */
export interface ScreenAsk<T> {
  ask: (what: T) => void
  /** The screen's side (in its setup). */
  taken: (take: (what: T) => void) => void
}
function screenAsk<T>(): ScreenAsk<T> {
  const asked = shallowRef<{ what: T }>()
  return {
    ask: (what) => void (asked.value = { what }),
    taken: (take) => {
      const lives = ref(true)
      onActivated(() => (lives.value = true))
      onDeactivated(() => (lives.value = false))
      watch(
        [asked, lives],
        ([a, on]) => {
          if (!a || !on) return
          asked.value = undefined
          take(a.what)
        },
        { immediate: true },
      )
    },
  }
}

/** The browser's side panel (its id). */
export const askBrowserPanel = screenAsk<string>()
/** The settings' page. */
export const askSettingsPage = screenAsk<string>()
/** «Моя работа»'s tab. */
export const askWorkTab = screenAsk<string>()
/** A task of the Jira list, by its key. */
export const askTask = screenAsk<string>()
/** The tab of the terminal's side panel. */
export const askTermTab = screenAsk<string>()
/** The dialogs of the header's menu. */
export const APP_DIALOGS = ['guide', 'info'] as const
export type AppDialog = (typeof APP_DIALOGS)[number]
export const askAppDialog = screenAsk<AppDialog>()
/** What of the HTTP section: its feature's tab, page or drawer. */
export const askHttpPart = screenAsk<string>()
