import { sitesMatch } from '../../shared/extensions/model'
import { requestBody, type BodyPart } from '../../shared/extensions/requestBody'
import type { filterCheck, TrafficInfo } from '../../shared/extensions/traffic'

/** A handler told of the requests done. */
export interface DoneTaker {
  /** Its extension's sites: it hears of no other site's requests, nor of what another site's page asks of them, whatever its filter. */
  sites: readonly string[]
  takes: ReturnType<typeof filterCheck>
  send(info: TrafficInfo): void
}
/** A request as Chromium starts it. */
export interface StartedRequest<W = unknown> {
  id: number
  url: string
  method: string
  resourceType: string
  webContents?: W
  /** The page (or the frame in it) that asks; none — not known (a worker's). */
  page?: string
  uploadData?: readonly BodyPart[]
}

/** Answers after which the browser asks another address anew, without the body — what was sent is done. */
const SENT_ANEW: ReadonlySet<number> = new Set([301, 302, 303])
const READS: ReadonlySet<string> = new Set(['GET', 'HEAD'])

/**
 * The requests the extensions want to hear of once done: the body is taken when a request starts (only of the ones a
 * handler takes), told with the answer's status. The request itself never waits for it.
 */
export class DoneWatch<W = unknown> {
  private readonly going = new Map<number, { info: TrafficInfo; to: DoneTaker[] }>()

  constructor(
    private readonly takers: () => readonly DoneTaker[],
    private readonly tabOf: (wc: W | undefined) => string | undefined,
  ) {}

  /** Requests waited for now. */
  get size(): number {
    return this.going.size
  }
  started(d: StartedRequest<W>): void {
    const req = { url: d.url, method: d.method, type: d.resourceType }
    const to = this.takers().filter((t) => t.takes(req) && sitesMatch(t.sites, d.url) && (!d.page || sitesMatch(t.sites, d.page)))
    // (sent elsewhere by a redirect: the same id again)
    if (!to.length) return void this.going.delete(d.id)
    const tabId = this.tabOf(d.webContents)
    this.going.set(d.id, { info: { id: d.id, ...req, ...(tabId ? { tabId } : {}), ...(d.page ? { page: d.page } : {}), ...requestBody(d.uploadData) }, to })
  }
  completed(d: { id: number; statusCode: number }): void {
    const r = this.going.get(d.id)
    if (!r) return
    this.going.delete(d.id)
    for (const t of r.to) t.send({ ...r.info, status: d.statusCode })
  }
  /** Answered by a redirect: a change sent is done here (a form saved, then its page read); the rest goes on under the same id. */
  redirected(d: { id: number; statusCode: number }): void {
    const r = this.going.get(d.id)
    if (r && SENT_ANEW.has(d.statusCode) && !READS.has(r.info.method.toUpperCase())) this.completed(d)
  }
  /** Broken off: nothing was done. */
  failed(id: number): void {
    this.going.delete(id)
  }
}
