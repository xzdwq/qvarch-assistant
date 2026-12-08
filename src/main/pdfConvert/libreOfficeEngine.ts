import { existsSync, mkdirSync, renameSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { OFFICE_FAMILIES, type DocFamily } from '../../shared/pdfConvert/constants'
import { runTool, type PdfEngine } from './pdfEngine'

/** Where LibreOffice is installed (Windows, Linux, macOS). */
const SOFFICE_PATHS = [
  join(process.env.ProgramFiles ?? 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'),
  join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe'),
  '/usr/bin/soffice',
  '/usr/lib/libreoffice/program/soffice',
  '/Applications/LibreOffice.app/Contents/MacOS/soffice',
]

/**
 * LibreOffice headless: the documents of Word, Excel, PowerPoint and OpenDocument. A profile of its own in the temp
 * folder — a LibreOffice the person has open is not touched (it would take the job over and keep it).
 */
export class LibreOfficeEngine implements PdfEngine {
  readonly families: readonly DocFamily[] = OFFICE_FAMILIES
  private readonly soffice = SOFFICE_PATHS.find((p) => existsSync(p))

  name = (): string => 'LibreOffice'
  available = (): Promise<boolean> => Promise.resolve(!!this.soffice)

  async toPdf(_f: DocFamily, src: string, out: string): Promise<void> {
    if (!this.soffice) throw new Error('LibreOffice не найден')
    const dir = join(dirname(out), 'lo-out')
    mkdirSync(dir, { recursive: true })
    const profile = pathToFileURL(join(dirname(out), 'lo-profile')).href
    let said = ''
    const code = await runTool({
      cmd: this.soffice,
      args: [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--nolockcheck', '--convert-to', 'pdf', '--outdir', dir, src],
      onLine: (l) => (said = l),
      timeoutError: 'LibreOffice не ответил вовремя — конвертация остановлена',
    })
    const made = join(dir, basename(src).replace(/\.[^.]+$/, '.pdf'))
    if (code !== 0 || !existsSync(made)) throw new Error(`LibreOffice не сконвертировал документ${said ? `: ${said}` : ''}`)
    renameSync(made, out)
  }
}
