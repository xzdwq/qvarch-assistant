import { imageEmbed } from '../mediaEmbed'

/** A page's element (or its text) as plain data: made from the DOM by the window, read here without one. */
export interface HtmlElement {
  tag: string
  attrs: Record<string, string>
  kids: HtmlNode[]
}
export type HtmlNode = string | HtmlElement

/** What the conversion knows and gathers. */
interface Ctx {
  base: string
  images: Set<string>
  /** Inside a table's cell: everything stays on one line. */
  cell?: boolean
  /** A code sample's language as the text is to name it. */
  lang: (lang: string) => string
}
type Handler = (n: HtmlElement, c: Ctx) => string

/** A table wider than this is cut (a span of millions is a mistake or an attack). */
const COLS_MAX = 100
const LANGUAGE = /(?:^|\s)(?:language|lang|brush:?)[-\s:]*([\w+#-]+)/i

const squeezed = (s: string) => s.replace(/\s+/g, ' ')
/** A text's own signs that Markdown would take for marks. */
const escaped = (s: string) => s.replace(/[\\`*[\]<]/g, '\\$&').replace(/(^|[^\p{L}\p{N}_])_|_(?![\p{L}\p{N}_])/gu, (m) => m.replace('_', '\\_'))
/** A paragraph that begins as a heading, a list or a quote would. */
const plainStart = (s: string) => s.replace(/^(#{1,6}\s|[-+]\s|>|={3,}|-{3,})/, '\\$1').replace(/^(\d{1,9})([.)]\s)/, '$1\\$2')
/** A mark put around a text, the spaces at its ends left outside. */
const marked = (sign: string, s: string) => {
  const inner = s.trim()
  return inner ? `${/^\s/.test(s) ? ' ' : ''}${sign}${inner}${sign}${/\s$/.test(s) ? ' ' : ''}` : s && ' '
}
/** A fence of backticks longer than any inside. */
const fence = (s: string, least: number) => '`'.repeat(Math.max(least, ...[...s.matchAll(/`+/g)].map((m) => m[0].length + 1)))

/** An address made whole; one that is not of the web — none. */
function whole(href: string | undefined, base: string, schemes: RegExp): string | undefined {
  if (!href?.trim()) return undefined
  try {
    const u = new URL(href.trim(), base)
    return schemes.test(u.protocol) ? u.href.replace(/\(/g, '%28').replace(/\)/g, '%29') : undefined
  } catch {
    return undefined
  }
}

/** The text as it is (code). */
const rawText = (n: HtmlNode): string => (typeof n === 'string' ? n : n.tag === 'br' ? '\n' : n.kids.map(rawText).join(''))
const inlineCode = (s: string) => {
  const t = squeezed(s).trim()
  if (!t) return ''
  const f = fence(t, 1)
  return t.startsWith('`') || t.endsWith('`') ? `${f} ${t} ${f}` : `${f}${t}${f}`
}

const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'button', 'input', 'select', 'textarea', 'svg', 'canvas', 'iframe', 'object', 'head', 'title', 'meta', 'link'])
const isHidden = (n: HtmlElement) => SKIPPED.has(n.tag) || 'hidden' in n.attrs || n.attrs['aria-hidden'] === 'true' || /display\s*:\s*none/i.test(n.attrs.style ?? '')

const withoutImages = (kids: readonly HtmlNode[]): HtmlNode[] => kids.flatMap((k): HtmlNode[] => (typeof k === 'string' ? [k] : k.tag === 'img' ? [] : [{ ...k, kids: withoutImages(k.kids) }]))
const imagesOf = (kids: readonly HtmlNode[]): HtmlElement[] => kids.flatMap((k) => (typeof k === 'string' || isHidden(k) ? [] : k.tag === 'img' ? [k] : imagesOf(k.kids)))
/**
 * What is in a mark, a link, a heading: its text and its pictures apart — a picture is a block of its own in a note,
 * the marks around it would be torn.
 */
const apart = (kids: readonly HtmlNode[], c: Ctx) => {
  const images = imagesOf(kids)
  return images.length ? { text: inline(withoutImages(kids), c), images: images.map((i) => image(i, c)).join('') } : { text: inline(kids, c), images: '' }
}
const mark =
  (sign: string): Handler =>
  (n, c) => {
    const { text, images } = apart(n.kids, c)
    return marked(sign, text) + images
  }
const strong = mark('**')
const em = mark('*')
const strike = mark('~~')
const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp|bmp|svg|avif)(?:[?#]|$)/i
const link: Handler = (n, c) => {
  const { text, images } = apart(n.kids, c)
  const url = whole(n.attrs.href, c.base, /^(https?|mailto|tel):$/)
  if (!url) return text + images
  // (a picture that is a link: to its larger self — the picture is enough; elsewhere — the link beside it)
  const named = text.trim() || (images && !IMAGE_FILE.test(url) ? altOf(imagesOf(n.kids)[0]) || 'ссылка' : '')
  return named ? (text.trim() ? `[${named}](${url})${images}` : `${images} [${named}](${url})`) : text + images
}
const altOf = (n: HtmlElement) => squeezed(n.attrs.alt ?? '').replace(/[[\]\\]/g, '').trim()
const image: Handler = (n, c) => {
  // (a picture not loaded yet has a stand-in for its address, the real one beside)
  const lazy = n.attrs['data-src']
  const url = whole(lazy && !/^\s*(?!data:)\S/i.test(n.attrs.src ?? '') ? lazy : n.attrs.src, c.base, /^(https?|data):$/)
  if (!url || (url.startsWith('data:') && !/^data:image\//i.test(url))) return ''
  // (a table's stay the site's: a cell is one line)
  if (!c.cell) c.images.add(url)
  return `![${altOf(n)}](${url})`
}
const code: Handler = (n) => inlineCode(rawText(n))
/** The elements inside a line (any other gives what is in it). */
const INLINE = new Map<string, Handler>([
  ['strong', strong],
  ['b', strong],
  ['em', em],
  ['i', em],
  ['s', strike],
  ['del', strike],
  ['strike', strike],
  ['code', code],
  ['kbd', code],
  ['samp', code],
  ['br', () => '  \n'],
  ['a', link],
  ['img', image],
])

function inline(kids: readonly HtmlNode[], c: Ctx): string {
  return kids.map((n) => (typeof n === 'string' ? escaped(squeezed(n)) : isHidden(n) ? '' : (INLINE.get(n.tag)?.(n, c) ?? inline(n.kids, c)))).join('')
}
/** A run of a line's pieces as a paragraph (nothing in it — ''). */
const paragraph = (kids: readonly HtmlNode[], c: Ctx) =>
  plainStart(
    inline(kids, c)
      .replace(/ *( {2}\n) */g, '$1')
      .replace(/(\S) {2,}(?=\S)/g, '$1 ')
      .replace(/^(?:\s*\n)+|\s+$/g, '')
      .trimStart(),
  )

const heading =
  (level: number): Handler =>
  (n, c) => {
    const { text, images } = apart(n.kids, c)
    const t = text.replace(/\s+/g, ' ').trim()
    return [t && (c.cell ? marked('**', t) : `${'#'.repeat(level)} ${t}`), images].filter(Boolean).join('\n\n')
  }
const list: Handler = (n, c) => {
  let number = Number(n.attrs.start) || 1
  const items: string[] = []
  for (const li of n.kids) {
    if (typeof li === 'string' || isHidden(li)) continue
    const sign = n.tag === 'ol' ? `${number++}. ` : '- '
    // (a list right after its item's line stays tight; two paragraphs of an item stay apart)
    const body = blocks(li.tag === 'li' ? li.kids : [li], c).reduce((s, b) => (s ? `${s}${/^(?:- |\d+\. )/.test(b) ? '\n' : '\n\n'}${b}` : b), '')
    if (body) items.push(`${sign}${body.replace(/\n(?=.)/g, `\n${' '.repeat(sign.length)}`)}`)
  }
  return items.join('\n')
}
const quote: Handler = (n, c) =>
  blocks(n.kids, c)
    .join('\n\n')
    .split('\n')
    .map((l) => (l ? `> ${l}` : '>'))
    .join('\n')
/** Lines of code: a block inside is a line of its own. */
const LINES = new Set(['div', 'p', 'li', 'tr'])
const codeText = (kids: readonly HtmlNode[]): string =>
  kids.reduce<string>((s, k) => {
    if (typeof k === 'string' || k.tag === 'br') return s + rawText(k)
    const inner = codeText(k.kids)
    return LINES.has(k.tag) ? `${s && !s.endsWith('\n') ? `${s}\n` : s}${inner.replace(/\n$/, '')}\n` : s + inner
  }, '')
const pre: Handler = (n, c) => {
  const text = codeText(n.kids).replace(/\n$/, '')
  if (c.cell) return text.split('\n').map(inlineCode).filter(Boolean).join('\n')
  const inner = n.kids.find((k): k is HtmlElement => typeof k !== 'string' && k.tag === 'code')
  const lang = n.attrs['data-language'] ?? LANGUAGE.exec(n.attrs.class ?? '')?.[1] ?? LANGUAGE.exec(inner?.attrs.class ?? '')?.[1] ?? ''
  const f = fence(text, 3)
  return text.trim() ? `${f}${c.lang(lang.replace(/[^\w+#-]/g, ''))}\n${text}\n${f}` : ''
}

/** A table's own rows (not the ones of a table in its cell). */
const rowsOf = (n: HtmlElement): HtmlElement[] => n.kids.flatMap((k) => (typeof k === 'string' || isHidden(k) ? [] : k.tag === 'tr' ? [k] : ['thead', 'tbody', 'tfoot'].includes(k.tag) ? rowsOf(k) : []))
const cellText = (n: HtmlElement, c: Ctx) => blocks(n.kids, { ...c, cell: true }).join('\n').split('\n').map((l) => l.trim()).filter(Boolean).join('<br>').replace(/\|/g, '\\|')
const spanOf = (v: string | undefined) => Math.min(COLS_MAX, Math.max(1, Math.floor(Number(v)) || 1))
const table: Handler = (n, c) => {
  const rows = rowsOf(n)
  // (a table in a cell: its cells' texts, line by line)
  if (c.cell) return rows.map((r) => r.kids.flatMap((k) => (typeof k === 'string' ? [] : [blocks(k.kids, c).join(' ')])).filter(Boolean).join(', ')).join('\n')
  const grid: string[][] = rows.map(() => [])
  rows.forEach((row, y) => {
    let x = 0
    for (const cell of row.kids) {
      if (typeof cell === 'string' || (cell.tag !== 'td' && cell.tag !== 'th')) continue
      while (grid[y][x] !== undefined) x++
      if (x >= COLS_MAX) break
      const w = Math.min(spanOf(cell.attrs.colspan), COLS_MAX - x)
      const h = Math.min(spanOf(cell.attrs.rowspan), rows.length - y)
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) grid[y + dy][x + dx] = dx || dy ? '' : cellText(cell, c)
      x += w
    }
  })
  const width = Math.max(0, ...grid.map((r) => r.length))
  if (!width) return ''
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`
  const caption = n.kids.find((k): k is HtmlElement => typeof k !== 'string' && k.tag === 'caption')
  const title = caption ? marked('**', paragraph(caption.kids, c)) : ''
  return [...(title ? [title, ''] : []), line(grid[0]), line(Array.from({ length: width }, () => '---')), ...grid.slice(1).map(line)].join('\n')
}

/** The elements that are blocks of their own; null — a box: what is in it is what counts. */
const BLOCKS = new Map<string, Handler | null>([
  ...[1, 2, 3, 4, 5, 6].map((l) => [`h${l}`, heading(l)] as const),
  ['ul', list],
  ['ol', list],
  ['blockquote', quote],
  ['pre', pre],
  ['table', table],
  ['hr', (_n, c) => (c.cell ? '' : '---')],
  ['summary', (n, c) => marked('**', paragraph(n.kids, c))],
  ['dt', (n, c) => marked('**', paragraph(n.kids, c))],
  ...['p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'nav', 'figure', 'figcaption', 'details', 'dl', 'dd', 'li', 'form', 'fieldset', 'address', 'body', 'html', 'tr', 'td', 'th', 'thead', 'tbody'].map((t) => [t, null] as const),
])
const hasBlock = (n: HtmlNode): boolean => typeof n !== 'string' && (BLOCKS.has(n.tag) || n.kids.some(hasBlock))

/** The blocks of a list of nodes, in order: the text between them — paragraphs. */
function blocks(kids: readonly HtmlNode[], c: Ctx): string[] {
  const out: string[] = []
  let line: HtmlNode[] = []
  const flush = () => {
    const p = paragraph(line, c)
    line = []
    if (p) out.push(p)
  }
  for (const n of kids) {
    if (typeof n !== 'string' && isHidden(n)) continue
    if (typeof n === 'string' || !hasBlock(n)) {
      line.push(n)
      continue
    }
    flush()
    const made = BLOCKS.get(n.tag)
    out.push(...(made ? [made(n, c)].filter(Boolean) : blocks(n.kids, c)))
  }
  flush()
  return out
}

/**
 * A page's part as Markdown, its addresses whole; `images` — its pictures' addresses as the text has them (a table's
 * not among them); `lang` — how a code sample's language is named.
 */
export function htmlMd(nodes: readonly HtmlNode[], baseUrl: string, lang = (l: string) => l): { md: string; images: string[] } {
  const c: Ctx = { base: baseUrl, images: new Set(), lang }
  const md = blocks(nodes, c).join('\n\n')
  return { md, images: [...c.images] }
}

const IMAGE = /!\[[^\]]*\]\(([^)\s]+)\)/g
/**
 * The pictures kept in the notebook put in place of their addresses — each on a line of its own, as a note has them
 * (in a table — left as they are: a cell is one line). `kept` — an address and its file.
 */
export function withKeptImages(md: string, kept: ReadonlyMap<string, string>): string {
  if (!kept.size) return md
  return md
    .split('\n')
    .map((l) => {
      if (l.startsWith('|') || ![...l.matchAll(IMAGE)].some((m) => kept.has(m[1]))) return l
      const lead = /^(?:\s|>)*/.exec(l)![0]
      const item = /^(?:[-+*]|\d+\.)\s+/.exec(l.slice(lead.length))?.[0] ?? ''
      const inner = lead + ' '.repeat(item.length)
      const parts: string[] = []
      let text = l.slice(lead.length + item.length)
      for (const m of text.matchAll(IMAGE)) {
        const file = kept.get(m[1])
        if (!file) continue
        const at = text.indexOf(m[0])
        parts.push(text.slice(0, at).trim(), imageEmbed(file))
        text = text.slice(at + m[0].length)
      }
      parts.push(text.trim())
      return lead + item + parts.filter(Boolean).join(`\n${inner.trimEnd()}\n${inner}`)
    })
    .join('\n')
}
