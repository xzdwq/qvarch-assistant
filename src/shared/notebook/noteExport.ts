import { escapeHtml } from '../html'
import { imageEmbedOf, type ImageEmbed } from '../mediaEmbed'
import { AUDIO_EMBED } from '../vault'
import { embedText, frontRange, MARK_LINE, noteEmbedOf } from './noteEmbed'
import { propsOf, propText } from './noteProps'

/**
 * A note made ready to leave the app (a PDF, an HTML page): its properties as a table at the top, the notes it
 * embeds put in (two levels at most — a note embedding itself stops there), its pictures inline, its links as their
 * words. The rest of the Markdown as it is (a component's fence stays a code block).
 */

export const EXPORT_FORMATS = ['pdf', 'html'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]
export const EXPORT_FORMAT_INFO: Record<ExportFormat, { title: string; ext: string; filter: string }> = {
  pdf: { title: 'PDF', ext: 'pdf', filter: 'Документ PDF' },
  html: { title: 'HTML', ext: 'html', filter: 'Страница HTML' },
}
export const isExportFormat = (v: unknown): v is ExportFormat => (EXPORT_FORMATS as readonly unknown[]).includes(v)

/** What the export asks of the vault. */
export interface ExportSource {
  /** Another note's text (a name as a link writes it); none — not there. */
  noteText(name: string): string | undefined
  /** A picture as a `data:` address (its path in the vault); none — not there. */
  image(rel: string): string | undefined
}
const MAX_DEPTH = 2
const FENCE = /^\s*(```|~~~)/
const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

/** The properties as a Markdown table (none — none). */
function propsTable(text: string): string[] {
  const ps = propsOf(text).filter((p) => propText(p.value) !== '')
  return ps.length ? ['| Свойство | Значение |', '| --- | --- |', ...ps.map((p) => `| ${esc(p.key)} | ${esc(propText(p.value))} |`), ''] : []
}
/** `[[note|words]]` → words, `[[note#place]]` → note › place (outside code). */
const linkWords = (line: string) => line.replace(/(?<!!)\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g, (_, t: string, words?: string) => words?.trim() || t.replace('#', ' › ').trim())

/** A picture inside the file; one shown at a width — by a tag (Markdown has no width), apart from the text around it. */
function pictureLines({ rel, width }: ImageEmbed, src: ExportSource): string[] {
  const data = src.image(rel)
  if (!data) return [`*(нет картинки ${rel})*`]
  return width ? ['', `<img src="${data}" alt="" width="${width}">`, ''] : [`![](${data})`]
}

/** The note's Markdown as exported. */
export function exportMarkdown(text: string, src: ExportSource, depth = 0): string {
  const front = frontRange(text)
  const lines = text.split('\n')
  const body = front ? lines.slice(front.to) : lines.filter((l, i) => !(i === 0 && MARK_LINE.test(l)))
  const out: string[] = depth ? [] : propsTable(text)
  let fence = false
  for (const line of body) {
    if (FENCE.test(line)) fence = !fence
    if (fence || FENCE.test(line)) {
      out.push(line)
      continue
    }
    const img = imageEmbedOf(line)
    const audio = AUDIO_EMBED.exec(line.trim())
    const embed = noteEmbedOf(line)
    if (img) out.push(...pictureLines(img, src))
    else if (audio) out.push(`*(аудиозапись ${audio[1].split('/').pop()})*`)
    else if (embed) {
      const other = src.noteText(embed.note)
      const part = other === undefined ? undefined : embedText(other, embed.place)
      const name = embed.place ? `${embed.note} › ${embed.place}` : embed.note
      if (part === undefined || depth >= MAX_DEPTH) out.push(`> *${name}*`)
      else out.push('', exportMarkdown(part, src, depth + 1), '')
    } else out.push(linkWords(line))
  }
  return out.join('\n').trim()
}

/** The page around the note's HTML: light, readable on screen and on paper. */
export function exportPage(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { max-width: 860px; margin: 32px auto; padding: 0 24px; font: 15px/1.6 "Segoe UI", system-ui, sans-serif; color: #1f2328; background: #fff; }
  h1, h2, h3, h4 { line-height: 1.25; margin: 1.4em 0 0.5em; }
  h1 { font-size: 1.9em; border-bottom: 1px solid #d8dee4; padding-bottom: 0.3em; }
  h2 { font-size: 1.45em; border-bottom: 1px solid #eaeef2; padding-bottom: 0.25em; }
  a { color: #0969da; }
  code { font: 0.88em Consolas, "Cascadia Mono", monospace; background: #f3f4f6; padding: 0.15em 0.35em; border-radius: 4px; }
  pre { background: #f6f8fa; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px 14px; overflow: auto; }
  pre code { background: none; padding: 0; white-space: pre-wrap; word-break: break-word; }
  table { border-collapse: collapse; margin: 1em 0; max-width: 100%; }
  th, td { border: 1px solid #d0d7de; padding: 6px 10px; text-align: left; vertical-align: top; }
  th { background: #f6f8fa; }
  blockquote { margin: 1em 0; padding: 0 1em; color: #57606a; border-left: 4px solid #d0d7de; }
  img { max-width: 100%; }
  hr { border: 0; border-top: 1px solid #d8dee4; margin: 1.5em 0; }
  @media print { body { margin: 0; max-width: none; } pre, table, img { break-inside: avoid; } }
</style></head>
<body>
${bodyHtml}
</body></html>
`
}
