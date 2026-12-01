import { app, webContents } from 'electron'
import type { TabStats } from '../../shared/browser/tabStats'

/**
 * What a tab's page does on the network, counted from the requests the session sends anyway (no protocol attached,
 * nothing slowed): how many since the page opened, when the last XHR / fetch went, when the last WebSocket was
 * opened (its messages are not seen at this level). With the memory of the page's process — the status line's word.
 */
const API_TYPES = new Set(['xhr', 'fetch'])
interface Counts {
  requests: number
  lastHttp?: number
  lastWs?: number
}

export class TabTraffic {
  private by = new Map<number, Counts>()

  /** A request a page sends (the session's onBeforeSendHeaders). */
  note(d: { webContentsId?: number; resourceType: string }): void {
    const id = d.webContentsId
    if (id === undefined) return
    // a new page: counted anew
    if (d.resourceType === 'mainFrame') this.by.set(id, { requests: 0 })
    const c = this.by.get(id) ?? { requests: 0 }
    this.by.set(id, c)
    c.requests++
    const now = Date.now()
    if (d.resourceType === 'webSocket') c.lastWs = now
    else if (API_TYPES.has(d.resourceType)) c.lastHttp = now
  }

  /** A page's counts and its process's memory (the pages gone meanwhile forgotten). */
  stats(wc: Electron.WebContents): TabStats {
    for (const id of this.by.keys()) if (!webContents.fromId(id)) this.by.delete(id)
    const c = this.by.get(wc.id) ?? { requests: 0 }
    const pid = wc.getOSProcessId()
    const m = app.getAppMetrics().find((x) => x.pid === pid)?.memory
    // (the process's own memory on Windows; elsewhere — its working set)
    const memoryKb = m ? (m.privateBytes ?? m.workingSetSize) : undefined
    return { ...c, ...(memoryKb ? { memoryKb } : {}) }
  }
}
