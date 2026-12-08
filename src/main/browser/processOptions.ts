import { app } from 'electron'
import { parseSwitches } from '../../shared/browser/chromeSwitches'
import { readBrowserSettingsFile } from './browserStore'

/**
 * How Chromium's processes start, as the browser's settings say: the switches on the command line (once, before the
 * app is ready — a change waits for a restart) and the pages' sandbox (for every page process made from then on).
 */

/** The switches' lines put on at this start (the settings told apart from them: «нужен перезапуск»). */
let atStart = ''
/** The pages' processes start in the sandbox. */
let sandboxed = true

/** The browser's settings read from its file (data folder `root`) and the switches put on — before `app` is ready. */
export function applyStartOptions(root: string): void {
  const s = readBrowserSettingsFile(root)
  atStart = s.switches
  sandboxed = s.pageSandbox
  for (const sw of parseSwitches(s.switches).switches) {
    if (sw.value) app.commandLine.appendSwitch(sw.name, sw.value)
    else app.commandLine.appendSwitch(sw.name)
  }
  if (atStart.trim()) console.log(`[browser] Chromium switches: ${atStart.replace(/\s*\n\s*/g, ' ')}`)
}

/** The switches' lines the app started with. */
export const switchesAtStart = (): string => atStart

/** The pages' processes (tabs, their popups and tools, hidden helper pages) start in the sandbox. */
export const pagesSandboxed = (): boolean => sandboxed
export function setPagesSandboxed(on: boolean): void {
  sandboxed = on
}
