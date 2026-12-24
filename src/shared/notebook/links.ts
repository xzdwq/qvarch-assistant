import { embedTarget } from '../mediaEmbed'
import { noteLinkUrl, parseNoteLink } from '../noteEvents'

/**
 * The links of a note, of every kind, found one way: a registry — each kind how it is written and what it points to.
 * The agent's context lists them, its `link_read` opens them; the editor and the chat read them the same way.
 */

/** A link found in a text. */
export type NoteLinkRef =
  /** `[[Name]]`, `[[folder/Name#Раздел|подпись]]` — a note (a part of it). */
  | { kind: 'note'; raw: string; target: string; section?: string; label?: string }
  /** `![[.images/x.png]]` — a file the note shows. */
  | { kind: 'file'; raw: string; target: string }
  /** `[…](qvarch://jira/KEY)` */
  | { kind: 'jira'; raw: string; target: string; label?: string }
  /** `[…](qvarch://event/day/id)` */
  | { kind: 'event'; raw: string; target: string; label?: string }
  /** `[…](qvarch://doc/<id>)` — a shared note (anyone of its space has it). */
  | { kind: 'doc'; raw: string; target: string; label?: string }
  /** `[…](qvarch://chat/<id>)` or the address bare — a chat (opens for whoever is in it; no path of a computer in it). */
  | { kind: 'chat'; raw: string; target: string; label?: string }
  /** `[…](https://…)` and bare addresses. */
  | { kind: 'web'; raw: string; target: string; label?: string }
export type LinkKind = NoteLinkRef['kind']

/** A shared note's link: its document, a code to join it by (one who has no access yet — gets it by a click), a place in it. */
export const docLink = (doc: string, title: string, join?: string, place?: string) =>
  `[${title.replace(/[[\]\n]/g, ' ').trim() || 'заметка'}](qvarch://doc/${doc}${join ? `?join=${join}` : ''}${place && placeKey(place) ? `#${encodeURIComponent(placeKey(place))}` : ''})`
/** A chat's link: its own id only — shared with others, it opens for those who are in the chat. */
export const chatUrl = (room: string): string => `qvarch://chat/${room}`
export const chatLink = (room: string, title: string): string => `[${title.replace(/[[\]\n]/g, ' ').replace(/\s+/g, ' ').trim() || 'чат'}](${chatUrl(room)})`
const CHAT_URL = /^qvarch:\/\/chat\/([\w-]{4,64})\/?$/i
/** A chat's link read: its room (none — not such a link). */
export const parseChatLink = (url: string): string | undefined => CHAT_URL.exec(url.trim())?.[1]
/**
 * A folder of the computer's link (`qvarch://dir/C:/work/app`): the path with `/` for separators, encoded only where a
 * Markdown link would break (spaces, brackets, `%`). It opens the folder in the system's explorer on this computer.
 */
export const dirUrl = (path: string): string =>
  `qvarch://dir/${encodeURI(path.trim().replace(/\\/g, '/')).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`
const DIR_URL = /^qvarch:\/\/dir\/(\S+)$/i
/** A folder's link read: its path, Windows ones with `\` again (none — not such a link). */
export function parseDirLink(url: string): string | undefined {
  const m = DIR_URL.exec(url.trim())
  if (!m) return undefined
  let path: string
  try {
    path = decodeURI(m[1])
  } catch {
    return undefined
  }
  // (a drive's path or a network one is Windows': its separators back)
  return /^[A-Za-z]:\/|^\/\/[^/]/.test(path) ? path.replace(/\//g, '\\') : path
}
const DOC_URL = /^qvarch:\/\/doc\/([0-9a-f-]{36})(?:\?join=([\w-]{4,32}))?(?:#([^\s)]+))?$/i
/** A shared note's link read: its document, its code, its place (none — not such a link). */
export function parseDocLink(url: string): { doc: string; join?: string; place?: string } | undefined {
  const m = DOC_URL.exec(url)
  if (!m) return undefined
  let place: string | undefined
  try {
    place = m[3] ? decodeURIComponent(m[3]) : undefined
  } catch {
    place = undefined
  }
  return { doc: m[1].toLowerCase(), ...(m[2] ? { join: m[2] } : {}), ...(place ? { place } : {}) }
}

/**
 * A place of a note as a link names it (`[[Заметка#место]]`, `qvarch://doc/<id>#место`): a heading's title or a
 * line's start, as one plain line — no list or heading marks, nothing a link's syntax would break on.
 */
export const placeKey = (line: string): string =>
  line
    .replace(/^\s*(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+|>\s*)/, '')
    .replace(/[[\]|#()\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim()
/** The line a place names (0-based): a heading of that title first, then a line that starts so; none — not found. */
export function placeLine(text: string, place: string): number | undefined {
  const want = placeKey(place).toLowerCase()
  if (!want) return undefined
  const keys = text.split('\n').map((l) => ({ heading: /^#{1,6}\s/.test(l), key: placeKey(l).toLowerCase() }))
  const at = [keys.findIndex((k) => k.heading && k.key === want), keys.findIndex((k) => k.key === want), keys.findIndex((k) => k.key.startsWith(want))].find((i) => i >= 0)
  return at
}

/** How each kind of link is written (an AI agent is told so: a link written so opens as the app opens it). */
export const LINK_GUIDE: Record<LinkKind, string> = {
  note: '[[Имя заметки]] или [[папка/Имя]]; на место в ней — [[Имя#Раздел]]; показать заметку или её раздел внутри другой — ![[Имя]] / ![[Имя#Раздел]] отдельной строкой',
  file: '![[.images/картинка.png]] — показать файл в заметке; картинку шириной 300 px — ![[.images/картинка.png|300]]',
  jira: `[KEY-1 Название задачи](${noteLinkUrl({ kind: 'jira', key: 'KEY-1' })}) — задача Jira: у всех читателей раскрывается карточкой с описанием`,
  event: `[Название](${noteLinkUrl({ kind: 'event', day: 'YYYY-MM-DD', id: 'id' })}) — событие «Моей работы» (ссылку дают work_today / work_period)`,
  doc: '[Название](qvarch://doc/<id>) — общая заметка (ссылку даёт share_to_chat)',
  chat: '[Название](qvarch://chat/<id>) — чат (link_read читает его последние сообщения)',
  web: '[текст](https://…)',
}

/** A Markdown link `[label](url)` by what its address is. */
function markdownLink(raw: string, label: string, url: string): NoteLinkRef | undefined {
  const ev = parseNoteLink(url)
  if (ev?.kind === 'jira') return { kind: 'jira', raw, target: url, label }
  if (ev?.kind === 'event') return { kind: 'event', raw, target: url, label }
  if (DOC_URL.test(url)) return { kind: 'doc', raw, target: url, label }
  if (CHAT_URL.test(url)) return { kind: 'chat', raw, target: url, label }
  if (/^https?:\/\//i.test(url)) return { kind: 'web', raw, target: url, label }
  return undefined
}

/** Each way a link is written: its pattern (global) and what a match points to (none — not a link after all). */
const LINK_FORMS: ReadonlyArray<{ re: RegExp; read: (m: RegExpMatchArray) => NoteLinkRef | undefined }> = [
  { re: /!\[\[([^\]\n]+)\]\]/g, read: (m) => ({ kind: 'file', raw: m[0], target: embedTarget(m[1]) }) },
  {
    re: /(?<!!)\[\[([^\]\n]+)\]\]/g,
    read: (m) => {
      const [ref, label] = m[1].split('|')
      const [target, section] = ref.split('#')
      return target.trim() ? { kind: 'note', raw: m[0], target: target.trim(), ...(section?.trim() ? { section: section.trim() } : {}), ...(label?.trim() ? { label: label.trim() } : {}) } : undefined
    },
  },
  { re: /(?<!!)\[([^\]\n]*)\]\(([^)\s]+)\)/g, read: (m) => markdownLink(m[0], m[1], m[2]) },
  // (the app's address pasted bare — not inside a Markdown link's brackets: a task, an event, a shared note, a chat;
  // a sentence's punctuation after it is not part of it)
  { re: /(?<![(\w/])qvarch:\/\/(?:jira|event|doc|chat)\/[^\s)\]<>"'`]*[^\s)\]<>"'`.,;:!?»]/g, read: (m) => bareAppLink(m[0]) },
]

/** The app's address written bare: what it points to, as the same address in a Markdown link (no label — shown as the address). */
function bareAppLink(url: string): NoteLinkRef | undefined {
  const kind = markdownLink(url, '', url)?.kind
  return kind === 'jira' || kind === 'event' || kind === 'doc' || kind === 'chat' ? { kind, raw: url, target: url } : undefined
}

/** The links of a text in their order, each once (the same link twice — once). Code blocks are not text: skipped. */
export function linksIn(text: string): NoteLinkRef[] {
  const prose = text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1\s*$/gm, (b) => b.replace(/[^\n]/g, ' '))
  const found: Array<{ at: number; link: NoteLinkRef }> = []
  for (const f of LINK_FORMS)
    for (const m of prose.matchAll(f.re)) {
      const link = f.read(m)
      if (link) found.push({ at: m.index ?? 0, link })
    }
  const key = (l: NoteLinkRef) => `${l.kind}:${l.target}:${l.kind === 'note' ? (l.section ?? '') : ''}`
  const seen = new Set<string>()
  const out: NoteLinkRef[] = []
  for (const { link } of found.sort((a, b) => a.at - b.at)) {
    if (seen.has(key(link))) continue
    seen.add(key(link))
    out.push(link)
  }
  return out
}

/** A link as an agent gives it: written as in a note, a bare http(s) address, or just a note's name. */
export function linkRefOf(s: string): NoteLinkRef {
  const t = s.trim()
  const found = linksIn(t)[0]
  if (found) return found
  if (/^https?:\/\/\S+$/i.test(t)) return { kind: 'web', raw: t, target: t }
  return { kind: 'note', raw: t, target: t.replace(/^\[\[|\]\]$/g, '') }
}

/** The links of a text to click (files are shown, not followed), in order, none inside another. */
function clickable(text: string): Array<{ at: number; link: NoteLinkRef }> {
  const found: Array<{ at: number; link: NoteLinkRef }> = []
  for (const f of LINK_FORMS)
    for (const m of text.matchAll(f.re)) {
      const link = f.read(m)
      if (link && link.kind !== 'file') found.push({ at: m.index ?? 0, link })
    }
  let end = 0
  return found
    .sort((a, b) => a.at - b.at)
    .filter((x) => {
      if (x.at < end) return false
      end = x.at + x.link.raw.length
      return true
    })
}
/** A text in parts: plain ones and links (a chat's message shows its links to click). */
export function linkParts(text: string): Array<{ text: string; link?: NoteLinkRef }> {
  const out: Array<{ text: string; link?: NoteLinkRef }> = []
  let at = 0
  for (const { at: start, link } of clickable(text)) {
    if (start > at) out.push({ text: text.slice(at, start) })
    out.push({ text: (link.kind !== 'file' && link.label) || link.target, link })
    at = start + link.raw.length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
/**
 * A text's links to notes given places where they name none (an agent's answer pointed at what it wrote):
 * `placeOf` — the place for a link (none — the link stays as it is).
 */
export function withPlaces(text: string, placeOf: (l: NoteLinkRef) => string | undefined): string {
  let out = ''
  let at = 0
  for (const { at: start, link } of clickable(text)) {
    out += text.slice(at, start)
    at = start + link.raw.length
    const place = link.kind === 'note' ? (link.section ? undefined : placeOf(link)) : link.kind === 'doc' && !parseDocLink(link.target)?.place ? placeOf(link) : undefined
    const key = place && placeKey(place)
    if (key && link.kind === 'note') out += `[[${link.target}#${key}${link.label ? `|${link.label}` : ''}]]`
    else if (key && link.kind === 'doc') out += `[${link.label ?? ''}](${link.target}#${encodeURIComponent(key)})`
    else out += link.raw
  }
  return out + text.slice(at)
}
/**
 * A text's `[[links]]` to notes moved, pointed at their new places (a link by name — the new name; by path — the new
 * path; its section and label kept). Code blocks are not touched. None changed — undefined.
 * `moved` — old path → new path; `before` — the notebook's notes before the move (how the links resolved then).
 */
export function relinked(text: string, moved: ReadonlyMap<string, string>, before: string[], resolve: (target: string, files: string[]) => string | undefined): string | undefined {
  let changed = false
  const parts = text.split(/^((?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)\s*$)/m)
  const out = parts.map((part, i) => {
    // (the odd parts are the code blocks the split kept)
    if (i % 2) return part
    return part.replace(/(?<!!)\[\[([^\]\n]+)\]\]/g, (raw, inner: string) => {
      const [ref, label] = inner.split('|')
      const [target, section] = ref.split('#')
      const to = moved.get(resolve(target.trim(), before) ?? '')
      if (!to) return raw
      changed = true
      const name = target.includes('/') ? to.replace(/\.md$/i, '') : (to.split('/').pop() ?? to).replace(/\.md$/i, '')
      return `[[${name}${section !== undefined ? `#${section}` : ''}${label !== undefined ? `|${label}` : ''}]]`
    })
  })
  return changed ? out.join('') : undefined
}
/** The heading level of each line (0 — not a heading); lines inside code fences (a `# comment` of a script) are not headings. */
function headingLevels(lines: string[]): number[] {
  let fence: string | undefined
  return lines.map((l) => {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(l)?.[1]
    if (fence) {
      // (closed by a bare run of the same char, at least as long)
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !l.trim().slice(marker.length).trim()) fence = undefined
      return 0
    }
    if (marker) {
      fence = marker
      return 0
    }
    return /^(#{1,6})\s/.exec(l)?.[1].length ?? 0
  })
}

/** Where a section lies: its heading's line, the line after its last one, its level; none — no such heading. */
function sectionRange(lines: string[], heading: string): { at: number; end: number; level: number } | undefined {
  const levels = headingLevels(lines)
  const want = heading.trim().toLowerCase()
  const at = lines.findIndex((l, i) => levels[i] > 0 && l.replace(/^#+\s*/, '').trim().toLowerCase() === want)
  if (at < 0) return undefined
  const level = levels[at]
  const end = levels.findIndex((n, i) => i > at && n > 0 && n <= level)
  return { at, end: end < 0 ? lines.length : end, level }
}

/** A part of a note: its heading's lines (to the next heading of the same level or higher); none — no such heading. */
export function sectionOf(text: string, heading: string): string | undefined {
  const lines = text.split('\n')
  const r = sectionRange(lines, heading)
  return r && lines.slice(r.at, r.end).join('\n')
}

/**
 * A note with its section `heading` written anew: its body replaced (the heading's level kept), or — no such section —
 * a `## heading` section appended at the end. `updated` — the section was there.
 */
export function withSection(text: string, heading: string, body: string): { text: string; updated: boolean } {
  const lines = text.split('\n')
  const r = sectionRange(lines, heading)
  if (!r) return { text: `${text.replace(/\n*$/, '')}\n\n## ${heading}\n${body.trim()}\n`, updated: false }
  const rest = lines.slice(r.end)
  // (its heading line kept as written: level and spelling)
  const block = [lines[r.at], body.trim()]
  // (a blank line kept before the next section)
  return { text: [...lines.slice(0, r.at), ...block, ...(rest.length ? ['', ...rest] : [''])].join('\n'), updated: true }
}
