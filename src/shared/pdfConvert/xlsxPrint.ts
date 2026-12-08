import { areaParts, isClipped, normalizeRange } from './cellRanges'
import { changesSheet, type ConvertOptions, type SheetInfo } from './constants'

/**
 * The print setup of an XLSX, read and changed right in the package's XML: the print areas (`_xlnm.Print_Area` names
 * in workbook.xml) and each sheet's page setup (`pageSetup`, `sheetPr/pageSetUpPr fitToPage`). Rewriting the book
 * with a library would drop its pictures and charts — here every other byte stays. Tags may carry a namespace prefix
 * (`x:worksheet`): it is taken from the root.
 */

export const WORKBOOK = 'xl/workbook.xml'
export const WORKBOOK_RELS = 'xl/_rels/workbook.xml.rels'
/** Paper size A4 (ECMA-376 `ST_PaperSize`). */
const A4 = '9'
/** Children of <worksheet> that come after pageSetup (in the schema's order). */
const AFTER_PAGE_SETUP = ['headerFooter', 'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'drawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst']
/** Children of <workbook> that definedNames comes after (the last one present). */
const BEFORE_DEFINED_NAMES = ['sheets', 'functionGroups', 'externalReferences']

/** A package's text part by its path (none — undefined). */
export type ReadPart = (path: string) => string | undefined

const unescapeXml = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, e: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
    if (e[0] !== '#') return named[e.toLowerCase()]
    return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
  })
const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const attrOf = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The namespace prefix of a part's root element («x:» or ''). */
const prefixOf = (xml: string, root: string): string => new RegExp(`<(\\w+:)?${root}\\b`).exec(xml)?.[1] ?? ''

/** An attribute set on a tag (replaced or added). */
function withAttr(tag: string, name: string, value: string): string {
  const re = new RegExp(`(\\s${name}=)"[^"]*"`)
  if (re.test(tag)) return tag.replace(re, `$1"${value}"`)
  return tag.endsWith('/>') ? `${tag.slice(0, -2)} ${name}="${value}"/>` : `${tag.slice(0, -1)} ${name}="${value}">`
}

/** A sheet's name as formulas write it: quoted unless a plain word. */
export const sheetRef = (name: string): string => (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`)

/** The parts of a defined name's formula split by commas outside quotes. */
function formulaParts(formula: string): string[] {
  const parts: string[] = []
  let cur = ''
  let quoted = false
  for (const ch of formula) {
    if (ch === "'") quoted = !quoted
    if (ch === ',' && !quoted) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  return [...parts, cur]
}

/** The workbook's sheets in order: their names and their parts' paths. */
export function workbookSheets(workbook: string, rels: string): Array<{ name: string; path: string }> {
  const targets = new Map<string, string>()
  for (const [tag] of rels.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)) {
    const id = attrOf(tag, 'Id')
    const target = attrOf(tag, 'Target')
    if (id && target) targets.set(id, target)
  }
  const p = prefixOf(workbook, 'workbook')
  return [...workbook.matchAll(new RegExp(`<${esc(p)}sheet\\b[^>]*>`, 'g'))].map(([tag]) => {
    const target = unescapeXml(targets.get(attrOf(tag, 'r:id') ?? '') ?? '')
    return { name: unescapeXml(attrOf(tag, 'name') ?? ''), path: target.startsWith('/') ? target.slice(1) : `xl/${target}` }
  })
}

const printAreaTags = (workbook: string): RegExp => {
  const p = esc(prefixOf(workbook, 'workbook'))
  return new RegExp(`<${p}definedName\\b[^>]*\\sname="_xlnm\\.Print_Area"[^>]*>[\\s\\S]*?</${p}definedName>`, 'g')
}
const sheetIdOf = (tag: string): number | undefined => {
  const id = attrOf(tag, 'localSheetId')
  return id === undefined ? undefined : Number(id)
}

/** The print areas set in the book, by sheet index («A1:J40», several — «A1:B9,D1:E9»). */
export function printAreasOf(workbook: string): Map<number, string> {
  const areas = new Map<number, string>()
  for (const [tag] of workbook.matchAll(printAreaTags(workbook))) {
    const sheet = sheetIdOf(tag)
    if (sheet === undefined) continue
    const formula = unescapeXml(tag.replace(/<[^>]+>/g, ''))
    const ranges = formulaParts(formula).map((part) => part.slice(part.lastIndexOf('!') + 1).replace(/\$/g, '').trim())
    areas.set(sheet, ranges.filter(Boolean).join(','))
  }
  return areas
}

/** Each sheet: its print area, its filled cells, whether the print leaves some of them out. */
export function inspectWorkbook(read: ReadPart): SheetInfo[] {
  const workbook = read(WORKBOOK)
  if (!workbook) throw new Error('Это не книга Excel (нет workbook.xml)')
  const areas = printAreasOf(workbook)
  return workbookSheets(workbook, read(WORKBOOK_RELS) ?? '').map(({ name, path }, i) => {
    const used = attrOf(/<(?:\w+:)?dimension\b[^>]*>/.exec(read(path) ?? '')?.[0] ?? '', 'ref')
    const printArea = areas.get(i)
    return { name, printArea, usedRange: used, clipped: !!(printArea && used && isClipped(printArea, used)) }
  })
}

/** The workbook with its print areas as chosen: the file's dropped (all, or the replaced sheets'), the own ones added. */
function patchWorkbook(workbook: string, sheets: Array<{ name: string }>, o: ConvertOptions): string {
  const own = new Map<number, string>()
  sheets.forEach((s, i) => o.printAreas[s.name] && own.set(i, o.printAreas[s.name]))
  if (!o.ignorePrintArea && !own.size) return workbook
  const p = prefixOf(workbook, 'workbook')
  let xml = workbook.replace(printAreaTags(workbook), (tag) => {
    const sheet = sheetIdOf(tag)
    return o.ignorePrintArea || (sheet !== undefined && own.has(sheet)) ? '' : tag
  })
  const names = [...own]
    .sort((a, b) => a[0] - b[0])
    .map(([i, area]) => {
      const ref = sheetRef(sheets[i].name)
      const formula = areaParts(area).map((r) => `${ref}!${normalizeRange(r)}`).join(',')
      return `<${p}definedName name="_xlnm.Print_Area" localSheetId="${i}">${escapeXml(formula)}</${p}definedName>`
    })
    .join('')
  // an emptied list goes (the schema wants at least one name in it)
  xml = xml.replace(new RegExp(`<${esc(p)}definedNames>\\s*</${esc(p)}definedNames>|<${esc(p)}definedNames/>`), '')
  if (!names) return xml
  const open = `<${p}definedNames>`
  if (xml.includes(open)) return xml.replace(open, open + names)
  const anchor = BEFORE_DEFINED_NAMES.map((t) => `</${p}${t}>`).filter((t) => xml.includes(t)).pop()
  if (!anchor) throw new Error('Не удалось записать область печати: в книге нет списка листов')
  return xml.replace(anchor, `${anchor}${open}${names}</${p}definedNames>`)
}

/** A sheet with its page setup as chosen: the orientation, fitted to the width or to one page. */
export function patchSheet(sheet: string, o: ConvertOptions): string {
  const p = prefixOf(sheet, 'worksheet')
  const found = new RegExp(`<${esc(p)}pageSetup\\b[^>]*>`).exec(sheet)?.[0]
  let tag = found ?? `<${p}pageSetup/>`
  if (o.orientation !== 'auto') tag = withAttr(tag, 'orientation', o.orientation)
  const fit = o.singlePageSheets || o.fitToWidth
  if (fit) {
    tag = withAttr(withAttr(tag, 'fitToWidth', '1'), 'fitToHeight', o.singlePageSheets ? '1' : '0')
    if (o.fitToWidth) tag = withAttr(tag, 'paperSize', A4)
  }
  let xml = fit ? fitToPage(sheet, p) : sheet
  if (found) return xml.replace(found, tag)
  const margins = new RegExp(`<${esc(p)}pageMargins\\b[^>]*/>`).exec(xml)?.[0]
  if (margins) return xml.replace(margins, margins + tag)
  // (a tag's name ends where its attributes or its end start: `<drawing` is not `<drawingHF`)
  const at = (t: string) => new RegExp(`${esc(t)}(?=[\\s/>]|$)`)
  const anchor = [...AFTER_PAGE_SETUP.map((t) => `<${p}${t}`), `</${p}worksheet>`].find((t) => at(t).test(xml))
  if (!anchor) throw new Error('Не удалось записать параметры страницы листа')
  return xml.replace(at(anchor), tag + anchor)
}

/** `sheetPr/pageSetUpPr fitToPage="1"` set (without it the fit is not used). */
function fitToPage(xml: string, p: string): string {
  const existing = new RegExp(`<${esc(p)}pageSetUpPr\\b[^>]*/>`).exec(xml)?.[0]
  if (existing) return xml.replace(existing, withAttr(existing, 'fitToPage', '1'))
  const child = `<${p}pageSetUpPr fitToPage="1"/>`
  const closed = new RegExp(`<${esc(p)}sheetPr\\b[^>]*/>`).exec(xml)?.[0]
  if (closed) return xml.replace(closed, `${closed.slice(0, -2)}>${child}</${p}sheetPr>`)
  if (xml.includes(`</${p}sheetPr>`)) return xml.replace(`</${p}sheetPr>`, `${child}</${p}sheetPr>`)
  const root = new RegExp(`<${esc(p)}worksheet\\b[^>]*>`).exec(xml)?.[0]
  if (!root) throw new Error('Лист книги не читается')
  return xml.replace(root, `${root}<${p}sheetPr>${child}</${p}sheetPr>`)
}

/** The parts changed by the options (path → new XML); nothing chosen — none. Unknown sheets named — an error. */
export function printSetupParts(read: ReadPart, o: ConvertOptions): Record<string, string> {
  if (!changesSheet(o)) return {}
  const workbook = read(WORKBOOK)
  if (!workbook) throw new Error('Это не книга Excel (нет workbook.xml)')
  const sheets = workbookSheets(workbook, read(WORKBOOK_RELS) ?? '')
  const unknown = Object.keys(o.printAreas).filter((n) => !sheets.some((s) => s.name === n))
  if (unknown.length) throw new Error(`В книге нет листов: ${unknown.join(', ')}`)
  const parts: Record<string, string> = {}
  const book = patchWorkbook(workbook, sheets, o)
  if (book !== workbook) parts[WORKBOOK] = book
  if (o.fitToWidth || o.singlePageSheets || o.orientation !== 'auto')
    for (const s of sheets) {
      const xml = read(s.path)
      if (xml) parts[s.path] = patchSheet(xml, o)
    }
  return parts
}
