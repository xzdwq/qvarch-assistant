import type { Session } from 'electron'
import { browserSession } from './profileSession'
import { previewOfHtml, type LinkCardData } from '../../shared/notebook/linkCards'

/** How long a page is waited for; how much of it is read (the head is near its start). */
const PAGE_TIMEOUT_MS = 8000
const PAGE_BYTES = 600_000
const ICON_BYTES = 150_000
/** A card kept this long; this many at most (the oldest go first). */
const KEEP_MS = 6 * 3600_000
const KEEP_MAX = 400

/** A response's body read up to `max` bytes (a huge page is not read whole). */
export async function readSome(res: Response, max: number): Promise<Uint8Array> {
  const reader = res.body?.getReader()
  if (!reader) return new Uint8Array()
  const parts: Uint8Array[] = []
  let size = 0
  while (size < max) {
    const { done, value } = await reader.read()
    if (done || !value) break
    parts.push(value)
    size += value.length
  }
  void reader.cancel().catch(() => undefined)
  const out = new Uint8Array(Math.min(size, max))
  let at = 0
  for (const p of parts) {
    const n = Math.min(p.length, out.length - at)
    out.set(p.subarray(0, n), at)
    at += n
  }
  return out
}

/**
 * The link cards' pages, read through the browser's profile (its cookies: an internal site one is signed in to shows
 * its own title): the head of the page, its icon as data. Kept for a while; one reading of a page at a time.
 */
export class LinkPreviews {
  private kept = new Map<string, { at: number; card: LinkCardData }>()
  private reading = new Map<string, Promise<LinkCardData>>()

  constructor(private readonly ses: () => Session) {}

  get(url: string): Promise<LinkCardData> {
    const hit = this.kept.get(url)
    if (hit && Date.now() - hit.at < KEEP_MS) return Promise.resolve(hit.card)
    const busy = this.reading.get(url)
    if (busy) return busy
    const p = this.read(url).finally(() => this.reading.delete(url))
    this.reading.set(url, p)
    return p
  }

  private async read(url: string): Promise<LinkCardData> {
    let card: LinkCardData
    try {
      const res = await this.ses().fetch(url, { headers: { accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' }, signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })
      const type = res.headers.get('content-type') ?? ''
      const html = /html|xml/i.test(type) ? new TextDecoder().decode(await readSome(res, PAGE_BYTES)) : ''
      const p = previewOfHtml(html, res.url || url)
      const icon = p.iconUrl ? await this.icon(p.iconUrl) : undefined
      card = { url, title: p.title, ...(p.description ? { description: p.description } : {}), site: p.site, ...(icon ? { icon } : {}) }
    } catch {
      // (not reached — the card shows the address only; asked again later)
      const p = previewOfHtml('', url)
      return { url, title: p.title, site: p.site }
    }
    this.keep(url, card)
    return card
  }

  /** A site's icon as a data address (none — not a picture, too big, not reached). */
  private async icon(src: string): Promise<string | undefined> {
    try {
      const res = await this.ses().fetch(src, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
      if (!res.ok || !/^image\//i.test(type)) return undefined
      const bytes = await readSome(res, ICON_BYTES + 1)
      if (!bytes.length || bytes.length > ICON_BYTES) return undefined
      return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`
    } catch {
      return undefined
    }
  }

  private keep(url: string, card: LinkCardData): void {
    this.kept.delete(url)
    this.kept.set(url, { at: Date.now(), card })
    while (this.kept.size > KEEP_MAX) this.kept.delete(this.kept.keys().next().value!)
  }
}

/** The one reader of the link cards' pages (the notes' cards, the AI's link_preview): one cache. */
export const linkPreviews = new LinkPreviews(browserSession)
