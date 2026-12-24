import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app, shell, type ShortcutDetails } from 'electron'

/**
 * The app's shortcuts in the Start menu. Windows takes an app's icon (the taskbar's too) from the shortcut with its
 * app id, whichever it finds — so each one with our id has our icon.
 */

export const APP_ID = 'com.qvarch.assistant'
/** Whom Windows wakes when a notification is pressed: one for all runs (none set — Electron makes a new one each time). */
const TOAST_ID = '{7C0E1C52-6F0B-4B7E-9D0A-5B1D2E8F4A63}'
const NAME = 'Qvarch Assistant'
/**
 * The shortcut Electron makes for itself at the first notification, named by its exe's product — ours is left as
 * Electron ships it (electron-builder.yml). One already there with this exe, folder and ids it leaves alone.
 */
const ELECTRONS_NAME = 'Electron'

/** The shortcuts as they must be: `exe` — the portable the person starts, `running` — the copy it unpacked. */
export function shortcutsOf(exe: string, running: string): Array<{ name: string; make: boolean; link: ShortcutDetails }> {
  const ours = { icon: exe, iconIndex: 0, appUserModelId: APP_ID, description: NAME }
  return [
    // (one made while the app ran from a temporary copy pointed there: that copy gone — a blank icon; none — not made)
    { name: NAME, make: false, link: { ...ours, target: exe } },
    { name: ELECTRONS_NAME, make: true, link: { ...ours, target: running, cwd: dirname(running), toastActivatorClsid: TOAST_ID } },
  ]
}
const isAs = (now: ShortcutDetails, want: ShortcutDetails) => (Object.keys(want) as Array<keyof ShortcutDetails>).every((k) => String(now[k] ?? '').toLowerCase() === String(want[k]).toLowerCase())
const read = (lnk: string): ShortcutDetails | undefined => {
  try {
    return shell.readShortcutLink(lnk)
  } catch {
    return undefined
  }
}

/** Who the app is to Windows (before the first window and notification); a run from the sources is another app. */
export function setAppIdentity(): void {
  app.setAppUserModelId(app.isPackaged ? APP_ID : `${APP_ID}.dev`)
  if (process.platform === 'win32' && app.isPackaged) app.setToastActivatorCLSID(TOAST_ID)
}
/** The portable's shortcuts put right (before the first notification). */
export function fixShortcuts(): void {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE
  if (process.platform !== 'win32' || !exe || !app.isPackaged) return
  const dir = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
  for (const { name, make, link } of shortcutsOf(exe, process.execPath)) {
    const lnk = join(dir, `${name}.lnk`)
    const there = existsSync(lnk)
    if (!there && !make) continue
    const now = there ? read(lnk) : undefined
    // (not readable; or by Electron's name, which any app made with it has, another app's: not ours to touch)
    if (there && (!now || (make && !now.appUserModelId?.startsWith(APP_ID)))) continue
    if (!now || !isAs(now, link)) shell.writeShortcutLink(lnk, there ? 'replace' : 'create', link)
  }
}
