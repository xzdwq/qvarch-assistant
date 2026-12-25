import { settledMemory, type FreedMemory } from '../../shared/browser/pageMemory'
import type { BrowserHost, Tab } from './tab'
import type { TabTraffic } from './tabTraffic'

/** A page busier than this does not answer the cleaning. */
const ANSWER_MS = 15_000
const PAUSE_MS = 300
const pause = () => new Promise<void>((r) => setTimeout(r, PAUSE_MS))

/**
 * A tab's page asked to give back the memory it no longer needs: V8 collects its garbage now, all of it, instead of
 * when it sees fit. The page goes on as it was (its scripts, what is typed, its scroll). Not
 * `Memory.forciblyPurgeJavaScriptMemory`: that one is for a page out of memory — it stops the page's scripts for good.
 */
export class PageMemory {
  constructor(
    private host: BrowserHost,
    private traffic: TabTraffic,
  ) {}

  private of(t: Tab): number | undefined {
    const wc = t.view.webContents
    return t.asleep || wc.isDestroyed() ? undefined : this.traffic.stats(wc).memoryKb
  }
  async free(t: Tab): Promise<FreedMemory | undefined> {
    const before = this.of(t)
    if (!before) return undefined
    const page = t.view
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_r, no) => (timer = setTimeout(() => no(new Error('Страница занята и не отвечает')), ANSWER_MS)))
    try {
      await Promise.race([this.host.cdp.use(t, 'memory').sendCommand('HeapProfiler.collectGarbage'), late])
    } finally {
      clearTimeout(timer)
      if (t.view === page) this.host.cdp.drop(t, 'memory')
    }
    const after = await settledMemory(() => this.of(t), pause)
    return after ? { before, after } : undefined
  }
}
