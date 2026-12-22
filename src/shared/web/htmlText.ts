import { decodeEntities } from '../notebook/linkCards'

/**
 * A page's HTML as text an agent reads (no browser, no scripts run): its title, its main part (`<main>` / `<article>`,
 * else the body) — headings as `#`, lists as `-`, table rows as `| |`, code kept as it is, links as `[text](address)`
 * (resolved against the page's address: where to go next is taken from them, not made up).
 */
export interface HtmlText {
  title: string
  text: string
}

/** Elements whose content is not the page's text. */
const DROPPED = ['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'canvas']
/** Elements that end a line. */
const BLOCKS = 'p|div|section|article|main|header|footer|nav|aside|ul|ol|dl|dt|dd|table|thead|tbody|tfoot|tr|blockquote|figure|figcaption|form|fieldset|details|summary|h[1-6]|li|hr'
/** A code block's placeholder (put back after the text is squeezed). */
const KEEP = (i: number) => `\u0000${i}\u0000`

const tagsOut = (s: string) => s.replace(/<[^>]*>/g, '')
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(2).find((x) => x !== undefined)

/** A link's address made absolute (none — it leads nowhere a reader goes: an anchor, a script, a mail). */
function hrefOf(raw: string | undefined, base: string): string | undefined {
  if (!raw) return undefined
  const h = decodeEntities(raw).trim()
  if (!h || h.startsWith('#') || /^(javascript|mailto|tel|data):/i.test(h)) return undefined
  try {
    return new URL(h, base).href
  } catch {
    return undefined
  }
}

/** The part of the page that holds its content (the first `<main>`, else `<article>`, else the body, else all). */
function mainPart(html: string): string {
  for (const t of ['main', 'article', 'body']) {
    const m = html.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*)</${t}>`, 'i'))
    if (m && tagsOut(m[1]).trim()) return m[1]
  }
  return html
}

export function htmlText(html: string, base: string): HtmlText {
  const title = decodeEntities(tagsOut(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')).replace(/\s+/g, ' ').trim()
  let s = mainPart(html).replace(/<!--[\s\S]*?-->/g, '')
  for (const t of DROPPED) s = s.replace(new RegExp(`<${t}\\b[\\s\\S]*?</${t}>`, 'gi'), '')
  // (code as it is: put aside, its lines and indents kept)
  const kept: string[] = []
  s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, body: string) => {
    kept.push(decodeEntities(tagsOut(body.replace(/<br\s*\/?>/gi, '\n'))).replace(/^\n+|\s+$/g, ''))
    return `\n${KEEP(kept.length - 1)}\n`
  })
  s = s
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, body: string) => `\n${'#'.repeat(Number(n))} ${tagsOut(body).replace(/\s+/g, ' ').trim()}\n`)
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_m, at: string, body: string) => {
      const text = tagsOut(body).replace(/\s+/g, ' ').trim()
      const href = hrefOf(attr(` ${at}`, 'href'), base)
      return text && href ? `[${text}](${href})` : text
    })
    .replace(/<img\b([^>]*)>/gi, (_m, at: string) => {
      const alt = attr(` ${at}`, 'alt')?.trim()
      return alt ? `[картинка: ${decodeEntities(alt)}]` : ''
    })
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(new RegExp(`</?(${BLOCKS})\\b[^>]*>`, 'gi'), '\n')
  s = decodeEntities(tagsOut(s))
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
  s = s.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => `\`\`\`\n${kept[Number(i)]}\n\`\`\``)
  return { title, text: s }
}
