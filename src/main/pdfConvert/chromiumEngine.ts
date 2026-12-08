import { BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { DocFamily } from '../../shared/pdfConvert/constants'
import { decodeText, imagePageHtml, textPageHtml } from '../../shared/pdfConvert/textPage'
import { CONVERT_TIMEOUT_MS, type PdfEngine } from './pdfEngine'

/** Margins of a business document (inches: 2 cm top and bottom, 2.5 cm left, 1.5 cm right). */
const TEXT_MARGINS = { top: 0.79, bottom: 0.79, left: 0.98, right: 0.59 }
const IMAGE_MARGINS = { top: 0.39, bottom: 0.39, left: 0.39, right: 0.39 }

/** A page laid out beside the source (in the job's temp folder) and how it is printed. */
interface PrintJob {
  html: string
  print: (w: BrowserWindow) => Promise<Electron.PrintToPDFOptions>
}
type ChromiumFamily = Extract<DocFamily, 'text' | 'image'>

/** Each family's page: a text — in its encoding, monospace; a picture — fitted into one A4 page, turned as it is wider. */
const JOBS: Record<ChromiumFamily, (src: string) => PrintJob> = {
  text: (src) => ({
    html: textPageHtml(decodeText(readFileSync(src)), basename(src)),
    print: () => Promise.resolve({ pageSize: 'A4', margins: TEXT_MARGINS }),
  }),
  image: (src) => ({
    html: imagePageHtml(basename(src)),
    print: async (w) => {
      const size = (await w.webContents.executeJavaScript('(() => { const i = document.images[0]; return i.decode().then(() => [i.naturalWidth, i.naturalHeight], () => null) })()')) as [number, number] | null
      if (!size) throw new Error('Картинка не читается')
      return { pageSize: 'A4', landscape: size[0] > size[1], margins: IMAGE_MARGINS, printBackground: true, pageRanges: '1' }
    },
  }),
}
const isChromium = (f: DocFamily): f is ChromiumFamily => f in JOBS

/** The app's own Chromium: text files and pictures printed to PDF in a window never shown (no focus taken). */
export class ChromiumEngine implements PdfEngine {
  readonly families: readonly DocFamily[] = ['text', 'image']
  name = (f: DocFamily): string => (f === 'image' ? 'изображение → PDF' : 'текст → PDF')
  available = (f: DocFamily): Promise<boolean> => Promise.resolve(isChromium(f))

  async toPdf(f: DocFamily, src: string, out: string): Promise<void> {
    if (!isChromium(f)) throw new Error('Этот формат так не конвертируется')
    const job = JOBS[f](src)
    const page = join(dirname(src), 'page.html')
    writeFileSync(page, job.html, 'utf8')
    // (a session of its own, kept in memory: nothing of the app's is seen, nothing is left)
    const w = new BrowserWindow({ show: false, webPreferences: { partition: 'pdf-convert', sandbox: true, contextIsolation: true, nodeIntegration: false } })
    const timer = setTimeout(() => !w.isDestroyed() && w.destroy(), CONVERT_TIMEOUT_MS)
    try {
      await w.loadFile(page)
      writeFileSync(out, await w.webContents.printToPDF(await job.print(w)))
    } finally {
      clearTimeout(timer)
      if (!w.isDestroyed()) w.destroy()
    }
  }
}
