import type JSZip from 'jszip'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { canEditPrint, changesSheet, extOf, familyOf, type Converted, type ConvertOptions, type DocFamily, type SheetInfo } from '../../shared/pdfConvert/constants'
import { inspectWorkbook, printSetupParts, WORKBOOK, WORKBOOK_RELS, workbookSheets } from '../../shared/pdfConvert/xlsxPrint'
import { ChromiumEngine } from './chromiumEngine'
import { LibreOfficeEngine } from './libreOfficeEngine'
import { OfficeEngine } from './officeEngine'
import type { PdfEngine } from './pdfEngine'

/** What a family needs when no engine takes it (said to the person). */
const MISSING_ENGINE: Record<DocFamily, string> = {
  pdf: '',
  word: 'Для документов Word нужен Microsoft Word или LibreOffice',
  sheet: 'Для таблиц нужен Microsoft Excel или LibreOffice',
  slides: 'Для презентаций нужен Microsoft PowerPoint или LibreOffice',
  text: '',
  image: '',
}

/** A zip's contents, jszip loaded on first use (nothing needs it at the app's start). */
const loadZip = async (bytes: Uint8Array): Promise<JSZip> => (await import('jszip')).default.loadAsync(bytes)

/** The parts an XLSX's print setup lives in: the book, its links, its sheets (read as text). */
async function printParts(zip: JSZip): Promise<Map<string, string>> {
  const parts = new Map<string, string>()
  const read = async (p: string) => {
    const f = zip.file(p)
    if (f) parts.set(p, await f.async('string'))
  }
  await read(WORKBOOK)
  await read(WORKBOOK_RELS)
  const book = parts.get(WORKBOOK)
  if (!book) throw new Error('Это не книга Excel (нет workbook.xml)')
  for (const s of workbookSheets(book, parts.get(WORKBOOK_RELS) ?? '')) await read(s.path)
  return parts
}

/**
 * Documents turned into PDF: a spreadsheet's print setup changed first (in its XML — whatever engine prints it), then
 * the first engine on this computer that takes the format. One conversion at a time (Office does not like two); each
 * in a temp folder of its own, gone after it.
 */
export class PdfConverter {
  /** In the order they are tried. */
  private readonly engines: PdfEngine[] = [new OfficeEngine(), new LibreOfficeEngine(), new ChromiumEngine()]
  private queue: Promise<unknown> = Promise.resolve()

  /** A spreadsheet's sheets (print areas, filled cells); not an editable book — none. */
  async inspect(name: string, bytes: Uint8Array): Promise<SheetInfo[]> {
    if (!canEditPrint(name)) return []
    const parts = await printParts(await loadZip(bytes))
    return inspectWorkbook((p) => parts.get(p))
  }

  /** The document as PDF, printed with the options (a spreadsheet's); queued behind the one going. */
  convert(name: string, bytes: Uint8Array, options: ConvertOptions): Promise<Converted> {
    const run = this.queue.then(() => this.convertNow(name, bytes, options))
    this.queue = run.catch(() => undefined)
    return run
  }

  private async convertNow(name: string, bytes: Uint8Array, options: ConvertOptions): Promise<Converted> {
    const family = familyOf(name)
    if (!family) throw new Error(`Формат «.${extOf(name) || '?'}» не поддерживается`)
    if (family === 'pdf') return { pdf: bytes, engine: 'PDF' }
    const engine = await this.engineFor(family)
    if (!engine) throw new Error(MISSING_ENGINE[family] || 'Нет программы, которая конвертирует этот формат')
    const dir = mkdtempSync(join(tmpdir(), 'qa-pdf-'))
    try {
      // (a name of our own: the person's file name never reaches a command line)
      const src = join(dir, `source.${extOf(name)}`)
      const out = join(dir, 'out.pdf')
      writeFileSync(src, await this.withPrintSetup(name, bytes, options))
      await engine.toPdf(family, src, out)
      return { pdf: new Uint8Array(readFileSync(out)), engine: engine.name(family) }
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    }
  }

  private async engineFor(family: DocFamily): Promise<PdfEngine | undefined> {
    for (const e of this.engines) if (e.families.includes(family) && (await e.available(family))) return e
    return undefined
  }

  /** An editable book with its print setup changed (only the parts that change; every other byte stays). */
  private async withPrintSetup(name: string, bytes: Uint8Array, o: ConvertOptions): Promise<Uint8Array> {
    if (!canEditPrint(name) || !changesSheet(o)) return bytes
    const zip = await loadZip(bytes)
    const parts = await printParts(zip)
    for (const [path, xml] of Object.entries(printSetupParts((p) => parts.get(p), o))) zip.file(path, xml)
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  }
}
