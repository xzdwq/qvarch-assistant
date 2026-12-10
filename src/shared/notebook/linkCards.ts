/**
 * Link cards: a link alone on its line of a note (a bare address, `<address>`, `[text](address)`) is drawn as a card —
 * a Jira task's (its key in a `/browse/KEY-1` address: the task's status, who has it) or a page's (its title,
 * description, icon). A link inside text stays a link; the note's Markdown is not changed.
 */

/** What a line's card is of. */
export type LinkCard = { kind: 'jira'; url: string; key: string } | { kind: 'web'; url: string }

const ALONE_URL = /^<?(https?:\/\/[^\s<>]+)>?$/i
const ALONE_LINK = /^\[[^\]\n]*\]\((https?:\/\/[^\s)]+)\)$/i
/** A Jira task's address: …/browse/KEY-123 (a query or a hash after it). */
const JIRA_BROWSE = /\/browse\/([A-Z][A-Z0-9_]*-\d+)\/?(?:[?#].*)?$/

/** The card a line is (none — not a link alone on its line). */
export function linkCardOf(line: string): LinkCard | undefined {
  const t = line.trim()
  const url = ALONE_URL.exec(t)?.[1] ?? ALONE_LINK.exec(t)?.[1]
  if (!url) return undefined
  const key = JIRA_BROWSE.exec(url)?.[1]
  return key ? { kind: 'jira', url, key } : { kind: 'web', url }
}

/**
 * A link inside text, as its chip: a page, a Jira task, an e-mail. Its target (an e-mail — `mailto:`) and what it
 * says: the link's own text, else the site and the address's last part («site.com › #2000529088»).
 */
export type LinkChip = { kind: 'jira'; url: string; key: string; label?: string } | { kind: 'web' | 'mail'; url: string; label: string }
const LABEL_TAIL_MAX = 28
export function linkChipOf(href: string, text?: string): LinkChip | undefined {
  const own = text?.trim() || undefined
  if (/^mailto:/i.test(href) || /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(href)) {
    const addr = href.replace(/^mailto:/i, '')
    return { kind: 'mail', url: `mailto:${addr}`, label: own ?? addr }
  }
  const url = /^www\./i.test(href) ? `https://${href}` : href
  if (!/^https?:\/\/[^\s/]+/i.test(url)) return undefined
  const key = JIRA_BROWSE.exec(url)?.[1]
  if (key) return { kind: 'jira', url, key, ...(own ? { label: own } : {}) }
  return { kind: 'web', url, label: own ?? addressLabel(url) }
}
/** «site.com › tail»: the host without «www.», then the hash, else the path's last part (shortened). */
function addressLabel(url: string): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return url.replace(/^https?:\/\//i, '')
  }
  const host = u.hostname.replace(/^www\./i, '')
  const seg = u.pathname.split('/').filter(Boolean).pop()
  let tail = u.hash.length > 1 ? u.hash : seg ? safeDecode(seg) : ''
  if (tail.length > LABEL_TAIL_MAX) tail = `${tail.slice(0, LABEL_TAIL_MAX - 1)}…`
  return tail ? `${host} › ${tail}` : host
}
const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** A page as its card shows it. */
export interface LinkPreview {
  url: string
  title: string
  description?: string
  /** The site's name (og:site_name), else its host. */
  site: string
  /** Where its icon is (read by main, given to the window as data). */
  iconUrl?: string
}

/** A card as the window gets it: the page's preview and its icon as data (the window loads no outside pictures). */
export type LinkCardData = Omit<LinkPreview, 'iconUrl'> & { icon?: string }

/** The text of a page's HTML a card shows, at most. */
const DESCRIPTION_MAX = 300
const TITLE_MAX = 200

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** HTML's character references in a text undone. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}
const clean = (s: string | undefined, max: number) => {
  const t = s ? decodeEntities(s).replace(/\s+/g, ' ').trim() : ''
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/** A tag's attributes (`<meta property="og:title" content="…">` → {property, content}). */
function attrsOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  const re = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? ''
  return out
}

/** A page's card read from its HTML (only its head matters): the Open Graph data first, then the plain tags. */
export function previewOfHtml(html: string, url: string): LinkPreview {
  const head = html.slice(0, html.search(/<body[\s>]/i) >= 0 ? html.search(/<body[\s>]/i) : 200_000)
  const meta: Record<string, string> = {}
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const a = attrsOf(tag)
    const name = (a.property ?? a.name ?? '').toLowerCase()
    if (name && a.content !== undefined && !(name in meta)) meta[name] = a.content
  }
  let iconHref: string | undefined
  for (const tag of head.match(/<link\b[^>]*>/gi) ?? []) {
    const a = attrsOf(tag)
    if (/\bicon\b/i.test(a.rel ?? '') && a.href) {
      iconHref = a.href
      break
    }
  }
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1]
  let host = url
  try {
    host = new URL(url).host
  } catch {
    // (not an address — the text as it is)
  }
  const title = clean(meta['og:title'] ?? meta['twitter:title'] ?? titleTag, TITLE_MAX) || host
  const description = clean(meta['og:description'] ?? meta['twitter:description'] ?? meta.description, DESCRIPTION_MAX)
  return { url, title, ...(description ? { description } : {}), site: clean(meta['og:site_name'], TITLE_MAX) || host, iconUrl: absoluteUrl(iconHref ?? '/favicon.ico', url) }
}

/** An address relative to a page made whole (none — not an address). */
export function absoluteUrl(href: string, base: string): string | undefined {
  try {
    const u = new URL(decodeEntities(href), base)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined
  } catch {
    return undefined
  }
}
