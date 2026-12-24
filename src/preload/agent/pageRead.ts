import { PAGE_EACH_MAX, PAGE_READ_MAX, PAGE_RECORD_MAX, PAGE_TABLE_ROWS, type PageAgentAnswer } from '../../shared/browser/pageAgent'
import { UI } from '../../shared/browser/uiKits'
import { HIDDEN, nameOf, textOf, visible } from '../recorder/domText'
import { locatorFor } from '../recorder/locators'
import { oneLook } from '../recorder/oneLook'
import { findAll, findOne, fullText, roleIn } from './findByLocator'
import { groupOf } from './pageGroups'

/**
 * A page read for an AI agent as structured text, not its DOM: headings `#`, list items `-`, tables `| |`, the
 * controls in place (`[button «Ответить»]`, `[textbox «Имя» = "…"]`), dialogs marked; alike blocks in a row said with
 * the locator to read them one record each. Hidden parts, icons and scripts are left out.
 */

/** Never read: hidden parts, icons, code of the page. */
const SKIP = `${HIDDEN}, noscript, template, input[type="hidden"]`
/** What a computed display makes a line of its own. */
const BLOCK = /^(block|flex|grid|list-item|table|flow-root|table-caption|table-row-group|table-header-group|table-footer-group)$/
/** Roles shown as controls in the text (pressed, typed into, picked). */
const CONTROL_ROLES: ReadonlySet<string> = new Set(['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'switch', 'combobox', 'tab', 'menuitem', 'option', 'slider', 'spinbutton'])
/** A link this long is a block (a card made a link): read as its content, not as one name. */
const LINK_AS_BLOCK = 160
/** Elements looked at at most (a page of a hundred thousand nodes is read in parts: within). */
const NODES_MAX = 80_000

/** The text being made: its lines, the line going on, where it stands. */
interface Out {
  lines: string[]
  line: string
  chars: number
  max: number
  full: boolean
  nodes: number
  indent: string
  bullet: string
  /** Inside a group already said (its blocks are not said again as groups). */
  grouped: number
  /** Only what lies in it is read (a heading's section); none — all. */
  range?: Range
}
const newOut = (max: number, grouped = 0, range?: Range): Out => ({ lines: [], line: '', chars: 0, max, full: false, nodes: 0, indent: '', bullet: '', grouped, range })

/** The line going on ends (an empty one is dropped, the same line twice — once). */
function flush(o: Out): void {
  const t = o.line.replace(/\s+/g, ' ').trim()
  o.line = ''
  if (!t) return
  const l = `${o.indent}${o.bullet}${t}`
  o.bullet = ''
  if (o.lines.at(-1) === l) return
  o.lines.push(l)
  o.chars += l.length + 1
  if (o.chars > o.max) o.full = true
}
/** A whole line of its own. */
function push(o: Out, s: string): void {
  flush(o)
  o.line = s
  flush(o)
}
/** Code as it is: its lines kept (not joined into one), as much as the text still holds. */
function pushCode(o: Out, code: string): void {
  flush(o)
  const room = Math.max(0, o.max - o.chars)
  const cut = code.length > room
  const body = cut ? code.slice(0, room) : code
  o.lines.push('```', ...body.split('\n'), ...(cut ? ['…'] : []), '```')
  o.chars += body.length + 8
  if (cut) o.full = true
}
/** A piece put on the line, a space before it when it would stick to the text. */
function inline(o: Out, s: string): void {
  if (o.line && !/\s$/.test(o.line) && s && !/^\s/.test(s)) o.line += ' '
  o.line += s
}

/** A control in words, with its value and state: `[textbox «Имя» = "Анна"]`, `[checkbox «Согласен» ✓]`. */
function controlToken(el: Element, role: string): string {
  const name = (nameOf(el, role) || fullText(el)).slice(0, 80)
  const input = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : undefined
  const value =
    el instanceof HTMLSelectElement
      ? [...el.selectedOptions].map((x) => x.text.trim()).join(', ')
      : input && !['checkbox', 'radio'].includes(input.type)
        ? input.type === 'password' && input.value
          ? '••••'
          : input.value
        : undefined
  const checked = el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type) ? el.checked : el.getAttribute('aria-checked') === null ? undefined : el.getAttribute('aria-checked') === 'true'
  const state = [
    checked === undefined ? '' : checked ? ' ✓' : ' ○',
    el.getAttribute('aria-selected') === 'true' ? ' (выбрано)' : '',
    el.getAttribute('aria-expanded') === 'true' ? ' (раскрыт)' : '',
    (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' ? ' (недоступна)' : '',
  ].join('')
  return `[${role}${name ? ` «${name}»` : ''}${value !== undefined ? ` = "${value.slice(0, 200)}"` : ''}${state}]`
}

/** A cell's text in one line (its own lines joined). */
function cellText(cell: Element): string {
  const o = newOut(400, 1)
  readChildren(cell, o)
  flush(o)
  return o.lines.map((l) => l.trim()).join(' / ').replace(/\|/g, '/')
}
/** A table, a row a line: `| a | b |`; past the limit — counted. */
function readTable(table: Element, o: Out): void {
  flush(o)
  const rows = [...table.querySelectorAll('tr, [role="row"]')].filter((r) => r.closest('table, [role="table"], [role="grid"], [role="treegrid"]') === table && visible(r))
  for (const [i, r] of rows.entries()) {
    if (i >= PAGE_TABLE_ROWS) {
      push(o, `…ещё ${rows.length - i} строк таблицы`)
      return
    }
    const cells = [...r.children].filter((c) => /^(TD|TH)$/.test(c.tagName) || /^(cell|gridcell|columnheader|rowheader)$/.test(c.getAttribute('role') ?? ''))
    push(o, `| ${cells.map(cellText).join(' | ')} |`)
  }
}

/** How each kind of element is read (the first that fits; none — its children are read). */
const KINDS: ReadonlyArray<{ fits: (el: Element, role: string | undefined) => boolean; read: (el: Element, o: Out, role: string) => void }> = [
  { fits: (el) => el.tagName === 'BR', read: (_el, o) => flush(o) },
  {
    fits: (_el, role) => role === 'heading',
    read: (el, o) => push(o, `${'#'.repeat(levelOf(el))} ${fullText(el).slice(0, 200)}`),
  },
  { fits: (el, role) => el.tagName === 'TABLE' || role === 'table' || role === 'grid' || role === 'treegrid', read: readTable },
  { fits: (el) => el.tagName === 'PRE', read: (el, o) => pushCode(o, (el.textContent ?? '').replace(/\r\n?/g, '\n').trimEnd()) },
  { fits: (el) => el.tagName === 'IFRAME', read: (_el, o) => inline(o, '[iframe — его содержимое не читается]') },
  {
    fits: (el, role) => role === 'img',
    read: (el, o) => {
      const alt = (el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '').trim()
      if (alt) inline(o, `[img «${alt.slice(0, 80)}»]`)
    },
  },
  { fits: (el, role) => !!role && CONTROL_ROLES.has(role) && !(role === 'link' && fullText(el).length > LINK_AS_BLOCK), read: (el, o, role) => inline(o, controlToken(el, role)) },
  {
    fits: (el) => el.matches(UI.dialog),
    read: (el, o) => {
      push(o, `── диалог «${textOf(el.querySelector(UI.dialogTitle) ?? el, 60)}» ──`)
      readChildren(el, o)
      push(o, '── конец диалога ──')
    },
  },
  {
    fits: (el, role) => role === 'listitem',
    read: (el, o) => {
      flush(o)
      const before = o.indent
      o.indent = `${before}  `
      o.bullet = '- '
      readChildren(el, o)
      flush(o)
      o.indent = before
    },
  },
]

/** A node read into the text; `inRow` — a child of a row (flex row): a piece of the line, not a line of its own. */
function walk(n: Node, o: Out, inRow: boolean): void {
  if (o.full || (o.range && !o.range.intersectsNode(n))) return
  if (n.nodeType === Node.TEXT_NODE) {
    o.line += n.textContent ?? ''
    return
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return
  const el = n as Element
  if (el.matches(SKIP) || ++o.nodes > NODES_MAX) return
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return
  if (cs.display === 'contents') {
    for (const c of el.childNodes) walk(c, o, inRow)
    return
  }
  const block = BLOCK.test(cs.display) && !inRow
  if (block) flush(o)
  // (a row's pieces apart: «Автор 11 минут назад», not «Автор11 минут назад»)
  else if (inRow && o.line && !/\s$/.test(o.line)) o.line += ' '
  const role = roleIn(el)
  const kind = KINDS.find((k) => k.fits(el, role))
  if (kind) kind.read(el, o, role ?? '')
  else readChildren(el, o)
  if (block) flush(o)
}
/** An element's children read; alike blocks among them — said first, with the locator to read them one by one. */
function readChildren(el: Element, o: Out): void {
  const g = o.grouped ? undefined : groupOf(el)
  if (g) push(o, `(${g.count} похожих блоков — по одному: page_read each=${g.loc})`)
  o.grouped += g ? 1 : 0
  const cs = getComputedStyle(el)
  const row = /flex/.test(cs.display) && !/column/.test(cs.flexDirection)
  for (const c of el.childNodes) walk(c, o, row)
  o.grouped -= g ? 1 : 0
}

/** An element (with its own kind) read into lines, at most `max` characters; `range` — only what lies in it. */
function outline(el: Element, max: number, grouped = 0, range?: Range): { text: string; full: boolean } {
  const o = newOut(max, grouped, range)
  walk(el, o, false)
  flush(o)
  return { text: o.lines.join('\n'), full: o.full }
}

const HEADINGS = 'h1, h2, h3, h4, h5, h6, [role="heading"]'
const levelOf = (h: Element) => Number(/^H(\d)$/.exec(h.tagName)?.[1] ?? h.getAttribute('aria-level') ?? 2)
/** A heading's section: from it up to the next heading of its level or higher (the document's end — none). */
function sectionOf(h: Element): Range {
  const all = [...document.querySelectorAll(HEADINGS)].filter(visible)
  const at = all.indexOf(h)
  const next = all.slice(at + 1).find((x) => levelOf(x) <= levelOf(h))
  const r = document.createRange()
  r.setStartBefore(h)
  if (next) r.setEndBefore(next)
  else r.setEndAfter(document.body.lastChild ?? document.body)
  return r
}

/** The page, or a part of it (`within` — a locator; a heading — its section), as structured text. */
export const readPage = (within?: string): PageAgentAnswer<'read'> => oneLook(() => pageText(within))
function pageText(within?: string): PageAgentAnswer<'read'> {
  const f = within ? findOne(within) : { el: document.body, count: 1 }
  if ('error' in f) return f
  const { text, full } = roleIn(f.el) === 'heading' ? outline(document.body, PAGE_READ_MAX, 0, sectionOf(f.el)) : outline(f.el, PAGE_READ_MAX)
  return { text: (text || '(текста нет)') + (full ? '\n…(дальше не прочитано: слишком много — сузь: within=…)' : '') }
}

/** The elements a locator finds (in a part — `within`), a record each: its locator and its text. */
export const readEach = (each: string, within?: string): PageAgentAnswer<'read'> => oneLook(() => recordsText(each, within))
function recordsText(each: string, within?: string): PageAgentAnswer<'read'> {
  const scope = within ? findOne(within) : { el: document.body, count: 1 }
  if ('error' in scope) return scope
  const r = findAll(each, scope.el)
  if ('error' in r) return r
  const els = r.els.filter(visible)
  if (!els.length) return { error: `Не найдено: ${each}` }
  const shown = els.slice(0, PAGE_EACH_MAX)
  const records = shown.map((el, i) => {
    const { text, full } = outline(el, PAGE_RECORD_MAX, 1)
    return `[${i + 1}] ${locatorFor(el)}\n${text || '(текста нет)'}${full ? '…' : ''}`
  })
  const head = `Найдено: ${els.length}${els.length > shown.length ? ` (показаны первые ${shown.length})` : ''}`
  return { text: [head, ...records].join('\n\n') }
}
