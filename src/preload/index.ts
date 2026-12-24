/// <reference lib="dom" />
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { QaApi } from '../shared/api'
import { QA_ROUTES, type Route } from '../shared/ipc/routes'
import { putThemeRoot, type ThemeRoot } from '../shared/theme'

/**
 * The window's bridge to the main process: `window.qa` built from the IPC contract (shared/ipc/routes) — a method
 * per route, crossing as the route says; the few local methods added by hand.
 */
function bridge(route: Route): (...args: unknown[]) => unknown {
  switch (route.kind) {
    case 'invoke':
      return (...args) => ipcRenderer.invoke(route.channel, ...args)
    case 'send':
      return (...args) => ipcRenderer.send(route.channel, ...args)
    case 'sync':
      return (...args) => ipcRenderer.sendSync(route.channel, ...args)
    case 'event':
      return (cb) => {
        const listener = (_e: unknown, ...args: unknown[]) => (cb as (...a: unknown[]) => void)(...args)
        ipcRenderer.on(route.channel, listener)
        return () => void ipcRenderer.off(route.channel, listener)
      }
  }
}

const routed = Object.fromEntries(Object.entries(QA_ROUTES).map(([name, route]) => [name, bridge(route)]))
const api = {
  ...routed,
  /** A dropped file's path on disk (the preload's own Electron API). */
  pathForFile: (file: File) => webUtils.getPathForFile(file),
} as unknown as QaApi

/** The user's theme on the page's root before anything is painted; the page's own `syncTheme` follows it from there. */
function themeBeforePaint(): void {
  // (no answer — the page shows its default look till its settings come)
  const theme = api.themeNow() as ThemeRoot | undefined
  if (!theme) return
  const put = () => {
    if (!document.documentElement) return false
    putThemeRoot(document.documentElement, theme)
    return true
  }
  if (put()) return
  // the document has no root yet: put as soon as the parser makes it
  const wait = new MutationObserver(() => put() && wait.disconnect())
  wait.observe(document, { childList: true })
}

themeBeforePaint()
contextBridge.exposeInMainWorld('qa', api)
