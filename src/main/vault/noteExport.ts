import { BrowserWindow, dialog } from 'electron'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { Marked } from 'marked'
import { EXPORT_FORMAT_INFO, exportMarkdown, exportPage, type ExportFormat } from '../../shared/notebook/noteExport'
import { filesOf, resolveWiki } from '../../shared/vault'
import type { Vault } from '../vault'

/**
 * A note saved as a PDF or an HTML page (shared/notebook/noteExport): one file, its pictures inside. A PDF is printed
 * by a window never shown, scripts off (the note's own HTML does not run), its session apart from the app's.
 */

const PRINT_TIMEOUT_MS = 60_000
/** A picture bigger than this is left out (a page of tens of MB is no use). */
const IMAGE_MAX = 15 * 1024 * 1024
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp' }
const md = new Marked({ gfm: true, breaks: true, async: false })

/** The note as a whole page (its HTML). */
export function noteExportHtml(vault: Vault, rel: string): string {
  const files = filesOf(vault.tree())
  const html = md.parse(
    exportMarkdown(vault.read(rel), {
      noteText: (name) => {
        const p = resolveWiki(name, files)
        return p ? vault.read(p) : undefined
      },
      image: (img) => {
        const file = vault.absPath(img)
        const mime = MIME[extname(file).toLowerCase()]
        if (!mime || !existsSync(file) || statSync(file).size > IMAGE_MAX) return undefined
        return `data:${mime};base64,${readFileSync(file).toString('base64')}`
      },
    }),
  ) as string
  return exportPage(noteTitle(rel), html)
}
const noteTitle = (rel: string) => rel.split('/').pop()!.replace(/\.md$/i, '')

/** A page printed to a PDF file (A4, its backgrounds kept). */
async function printPdf(html: string, out: string): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'qa-export-'))
  const page = join(dir, 'page.html')
  writeFileSync(page, html, 'utf8')
  const w = new BrowserWindow({ show: false, webPreferences: { partition: 'note-export', sandbox: true, javascript: false, contextIsolation: true, nodeIntegration: false } })
  const timer = setTimeout(() => !w.isDestroyed() && w.destroy(), PRINT_TIMEOUT_MS)
  try {
    await w.loadFile(page)
    writeFileSync(out, await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 } }))
  } finally {
    clearTimeout(timer)
    if (!w.isDestroyed()) w.destroy()
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Each format written to its file. */
const WRITERS: Record<ExportFormat, (html: string, out: string) => Promise<void>> = {
  html: (html, out) => Promise.resolve(writeFileSync(out, html, 'utf8')),
  pdf: printPdf,
}

/** A note written as a file of the format: to `out`, or where the dialog says (none — the dialog cancelled). */
export async function exportNote(vault: Vault, rel: string, format: ExportFormat, owner: BrowserWindow | undefined, out?: string): Promise<string | undefined> {
  if (!/\.md$/i.test(rel)) throw new Error('Экспортируется только заметка')
  const info = EXPORT_FORMAT_INFO[format]
  let file = out
  if (!file) {
    const opts = { defaultPath: `${noteTitle(rel)}.${info.ext}`, filters: [{ name: info.filter, extensions: [info.ext] }] }
    const r = owner ? await dialog.showSaveDialog(owner, opts) : await dialog.showSaveDialog(opts)
    if (r.canceled || !r.filePath) return undefined
    file = r.filePath
  }
  await WRITERS[format](noteExportHtml(vault, rel), file)
  return file
}
