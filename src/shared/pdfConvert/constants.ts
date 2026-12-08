/**
 * Documents turned into PDF before signing: the families of formats (each converted by its own engines), the
 * spreadsheet print settings and their defaults.
 */

/** Families of formats: how a file becomes a PDF. */
export const DOC_FAMILIES = ['pdf', 'word', 'sheet', 'slides', 'text', 'image'] as const
export type DocFamily = (typeof DOC_FAMILIES)[number]

/** Every extension taken, by family (lower case, no dot). */
export const FAMILY_EXTENSIONS: Record<DocFamily, readonly string[]> = {
  pdf: ['pdf'],
  word: ['doc', 'docx', 'docm', 'dot', 'dotx', 'odt', 'rtf'],
  sheet: ['xls', 'xlsx', 'xlsm', 'xlsb', 'ods'],
  slides: ['ppt', 'pptx', 'pps', 'ppsx', 'odp'],
  text: ['txt', 'log', 'md', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'ini', 'sql'],
  image: ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp'],
}
/** Office documents: printed by an office suite (Microsoft Office, LibreOffice) — seconds, not a moment. */
export const OFFICE_FAMILIES = ['word', 'sheet', 'slides'] as const satisfies readonly DocFamily[]
export type OfficeFamily = (typeof OFFICE_FAMILIES)[number]
export const isOfficeFamily = (f: DocFamily | undefined): f is OfficeFamily => OFFICE_FAMILIES.some((x) => x === f)
/** Spreadsheets whose print setup can be changed (an Open XML package); the others are printed as set in the file. */
export const PRINT_EDITABLE_EXTENSIONS: readonly string[] = ['xlsx', 'xlsm']

/** The extension of a file name (lower case, no dot; none — ''). */
export const extOf = (name: string): string => /\.([^./\\]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''
/** The family of a file (by its extension); not taken — undefined. */
export function familyOf(name: string): DocFamily | undefined {
  const ext = extOf(name)
  return DOC_FAMILIES.find((f) => FAMILY_EXTENSIONS[f].includes(ext))
}
export const canEditPrint = (name: string): boolean => PRINT_EDITABLE_EXTENSIONS.includes(extOf(name))
/** The `accept` of a file picker: every format taken. */
export const ACCEPT_DOCS = DOC_FAMILIES.flatMap((f) => FAMILY_EXTENSIONS[f].map((e) => `.${e}`)).join(',')
/** The PDF's name for a document («Отчёт.xlsx» → «Отчёт.pdf»). */
export const pdfNameOf = (name: string): string => `${name.replace(/\.[^./\\]+$/, '') || 'Документ'}.pdf`

export const ORIENTATIONS = ['auto', 'portrait', 'landscape'] as const
export type Orientation = (typeof ORIENTATIONS)[number]
export const ORIENTATION_LABELS: Record<Orientation, string> = { auto: 'Как в файле', portrait: 'Книжная', landscape: 'Альбомная' }

/** A spreadsheet's print settings, chosen while looking at the preview. */
export interface ConvertOptions {
  /** Print the whole filled range of every sheet. */
  ignorePrintArea: boolean
  /** Every sheet scaled to the page width (A4). */
  fitToWidth: boolean
  /** Every sheet on one page (scaled down to it). */
  singlePageSheets: boolean
  orientation: Orientation
  /** Sheet name → its own print area («A1:J40», several — «A1:B9,D1:E9»). */
  printAreas: Record<string, string>
}
export const DEFAULT_CONVERT_OPTIONS: ConvertOptions = { ignorePrintArea: false, fitToWidth: false, singlePageSheets: false, orientation: 'auto', printAreas: {} }

/** Do the options change the workbook (else it is converted as it is)? */
export const changesSheet = (o: ConvertOptions): boolean => o.ignorePrintArea || o.fitToWidth || o.singlePageSheets || o.orientation !== 'auto' || Object.keys(o.printAreas).length > 0

/** Options as they came over IPC: only the known fields of the right types (empty areas left out). */
export function cleanConvertOptions(v: unknown): ConvertOptions {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const areas = o.printAreas && typeof o.printAreas === 'object' ? (o.printAreas as Record<string, unknown>) : {}
  return {
    ignorePrintArea: o.ignorePrintArea === true,
    fitToWidth: o.fitToWidth === true,
    singlePageSheets: o.singlePageSheets === true,
    orientation: ORIENTATIONS.find((x) => x === o.orientation) ?? 'auto',
    printAreas: Object.fromEntries(Object.entries(areas).filter((e): e is [string, string] => typeof e[1] === 'string' && !!e[1].trim()).map(([k, a]) => [k, a.trim()])),
  }
}

/** A sheet of a workbook as the print sees it. */
export interface SheetInfo {
  name: string
  /** As set in the file («A1:J40»), none — undefined. */
  printArea?: string
  /** The filled cells. */
  usedRange?: string
  /** The print area leaves filled cells out — the PDF will be cut off. */
  clipped: boolean
}

/** A converted document: the PDF and what made it. */
export interface Converted {
  pdf: Uint8Array
  engine: string
}
