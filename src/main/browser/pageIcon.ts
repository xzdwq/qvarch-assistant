import type { Session } from 'electron'
import { sameSite } from '../../shared/browser/bookmarkTree'
import type { BrowserHost, Tab } from './tab'

/** A picture's type by its first bytes (servers name icons anyhow): the kinds an icon comes as. */
const PICTURES: Array<{ type: string; is: (b: Buffer) => boolean }> = [
  { type: 'image/x-icon', is: (b) => b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 },
  { type: 'image/png', is: (b) => b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG' },
  { type: 'image/gif', is: (b) => b.toString('latin1', 0, 3) === 'GIF' },
  { type: 'image/jpeg', is: (b) => b[0] === 0xff && b[1] === 0xd8 },
  { type: 'image/webp', is: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { type: 'image/svg+xml', is: (b) => /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(b.toString('utf8', 0, 512)) },
]
/** What a fetched body is as a picture: its type, or '' (not a picture — a page sent in its place). */
function pictureType(buf: Buffer, said: string): string {
  if (!buf.length) return ''
  const seen = PICTURES.find((p) => p.is(buf))?.type
  return seen ?? (/^image\/(?!svg)/i.test(said) ? said : '')
}
/** An icon larger than this is not taken (the tab shows 14 px). */
const ICON_MAX = 64 * 1024
/** What a server answers when it has no such file (any other refusal says nothing of the icon). */
const NO_FILE: ReadonlySet<number> = new Set([404, 410])
/**
 * A page's icon from its candidates (the window's rules allow no remote pictures: it comes over as data) — the first
 * that is a picture; none is (missing, a page sent instead of it) — '' (the page has none); none came because of the
 * network or the server — undefined: not known.
 */
async function fetchIcon(ses: Session, icons: string[]): Promise<string | undefined> {
  let known = true
  for (const src of icons) {
    if (src.startsWith('data:image/')) return src
    try {
      const r = await ses.fetch(src)
      if (!r.ok) {
        known &&= NO_FILE.has(r.status)
        continue
      }
      const buf = Buffer.from(await r.arrayBuffer())
      const type = pictureType(buf, r.headers.get('content-type') ?? '')
      if (type && buf.length <= ICON_MAX) return `data:${type};base64,${buf.toString('base64')}`
    } catch {
      known = false
    }
  }
  return known ? '' : undefined
}

/**
 * The icon of a tab's page — of the page shown, never of another one: while the next page is on its way the old one
 * still lives and may tell of its icon (or its picture comes only now), and the tab's address is the next one's
 * already. So nothing is taken from the leaving till the next page is there; it never came (a download, stopped) —
 * the old page's icon is back. Also what address the page was asked by (`from`): it may have led elsewhere.
 */
export class PageIcon {
  private leaving = false
  private kept?: { icon?: string; url: string }
  /** The latest news of an icon: an earlier one fetched later is dropped. */
  private news = 0

  constructor(
    private readonly b: Pick<BrowserHost, 'ses' | 'changed'>,
    private readonly tab: Tab,
  ) {
    const wc = tab.view.webContents
    wc.on('did-start-navigation', (d) => {
      if (d.isMainFrame && !d.isSameDocument) this.leave(d.url)
    })
    wc.on('did-navigate', () => this.arrived())
    wc.on('did-stop-loading', () => this.stayed())
    wc.on('page-favicon-updated', (_e, icons) => void this.told(icons))
  }

  /** (the tab's page made anew — asleep, restarted: the old one's news are not its own) */
  private get current(): boolean {
    return this.tab.icon === this
  }
  /** The page is being left for an address (`anew` — asked by the person: not a step of the way there). */
  leave(url: string, anew = false): void {
    const { t } = this.tab
    if (!this.leaving) {
      this.kept = { icon: t.favicon, url: t.url }
      // (been where it was asked to: this is another way; else — one of its steps, a sign-in on another site)
      if (t.favicon !== undefined && sameSite(t.from, t.url)) t.from = undefined
    }
    this.leaving = true
    this.news++
    t.favicon = undefined
    t.from = anew ? url : (t.from ?? url)
  }
  private arrived(): void {
    this.leaving = false
    this.news++
    this.tab.t.favicon = undefined
  }
  /** The loading ended with no new page: still the old one. */
  private stayed(): void {
    const { t } = this.tab
    if (!this.current || !this.leaving || t.error || t.url !== this.kept?.url) return
    this.leaving = false
    t.favicon = this.kept.icon
    this.b.changed()
  }
  private async told(icons: string[]): Promise<void> {
    if (!this.current || this.leaving) return
    const mine = ++this.news
    const icon = await fetchIcon(this.b.ses, icons)
    if (!this.current || mine !== this.news || icon === undefined) return
    this.tab.t.favicon = icon
    this.b.changed()
  }
}
