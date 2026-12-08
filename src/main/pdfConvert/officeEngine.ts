import { execFile } from 'node:child_process'
import { isOfficeFamily as isOffice, OFFICE_FAMILIES, type DocFamily, type OfficeFamily } from '../../shared/pdfConvert/constants'
import { runTool, type PdfEngine } from './pdfEngine'

/** Each Office program: its COM name, its process, its name for the person. */
const OFFICE_APPS: Record<OfficeFamily, { progId: string; process: string; title: string }> = {
  word: { progId: 'Word.Application', process: 'WINWORD', title: 'Microsoft Word' },
  sheet: { progId: 'Excel.Application', process: 'EXCEL', title: 'Microsoft Excel' },
  slides: { progId: 'PowerPoint.Application', process: 'POWERPNT', title: 'Microsoft PowerPoint' },
}

/** Where the export failed → what to tell the person (Office's own words follow — they are vague: «cannot get the property Open»). */
const STEP_ERRORS: Record<string, (title: string) => string> = {
  start: (t) => `${t} не запустился`,
  open: (t) => `${t} не открыл файл: он защищён паролем, повреждён или записан с ошибкой`,
  export: (t) => `${t} не смог напечатать документ в PDF (пустой документ или нечего печатать)`,
}

/** A PowerShell single-quoted literal. */
const psText = (s: string) => `'${s.replace(/'/g, "''")}'`

/**
 * Open the document hidden, read-only, macros and links off, and export it as PDF. Word and PowerPoint keep one
 * process: one the person has open is neither hidden nor closed (only this document is). A password file would show
 * an invisible password prompt and hang — a wrong opening password is given, so it fails at once (a write password
 * is not: read-only does not ask for it, and Excel refuses a wrong one even for a book without it). Prints a JSON line with
 * the pids it started (killed if it hangs), then `{"ok":true}` or `{"error":…}`.
 */
function exportScript(family: OfficeFamily, src: string, out: string): string {
  const app = OFFICE_APPS[family]
  return `
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$src = ${psText(src)}; $out = ${psText(out)}; $kind = '${family}'
$no = [Reflection.Missing]::Value; $pw = 'qa-not-the-password'
$before = @(Get-Process -Name '${app.process}' -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$app = $null; $doc = $null; $mine = @(); $step = 'start'
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)) }
try {
  $app = New-Object -ComObject '${app.progId}'
  $mine = @(Get-Process -Name '${app.process}' -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })
  Say @{ pids = $mine }
  try { $app.AutomationSecurity = 3 } catch {}
  switch ($kind) {
    'word' {
      $app.DisplayAlerts = 0
      if ($mine.Count) { $app.Visible = $false }
      $step = 'open'; $doc = $app.Documents.Open($src, $false, $true, $false, $pw, $pw, $false, $no, $no, 0, $no, $false)
      $step = 'export'; $doc.ExportAsFixedFormat($out, 17)
      $doc.Close(0)
    }
    'sheet' {
      $app.DisplayAlerts = $false; $app.Visible = $false; $app.AskToUpdateLinks = $false
      $step = 'open'; $doc = $app.Workbooks.Open($src, 0, $true, $no, $pw, $no, $true, $no, $no, $false, $false, $no, $false)
      $step = 'export'; $doc.ExportAsFixedFormat(0, $out, 0, $true, $false)
      $doc.Close($false)
    }
    'slides' {
      $app.DisplayAlerts = 1
      $step = 'open'; $doc = $app.Presentations.Open($src, -1, 0, 0)
      $step = 'export'; $doc.SaveAs($out, 32)
      $doc.Close()
    }
  }
  $doc = $null
  Say @{ ok = $true }
} catch {
  Say @{ error = $_.Exception.Message; step = $step }
} finally {
  if ($doc) { try { if ($kind -eq 'sheet') { $doc.Close($false) } elseif ($kind -eq 'word') { $doc.Close(0) } else { $doc.Close() } } catch {} }
  if ($app) {
    # (Excel from COM is always a process of its own; Word / PowerPoint — only when it was not running)
    if ($kind -eq 'sheet' -or $mine.Count) { try { $app.Quit() } catch {} }
    try { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) } catch {}
  }
}
`
}

/** Microsoft Office through its COM automation (Windows): Word, Excel, PowerPoint print as the file says. */
export class OfficeEngine implements PdfEngine {
  readonly families: readonly DocFamily[] = OFFICE_FAMILIES
  private readonly found = new Map<OfficeFamily, Promise<boolean>>()

  name = (f: DocFamily): string => (isOffice(f) ? OFFICE_APPS[f].title : 'Microsoft Office')

  /** The program is registered for automation (asked once). */
  available(f: DocFamily): Promise<boolean> {
    if (process.platform !== 'win32' || !isOffice(f)) return Promise.resolve(false)
    let p = this.found.get(f)
    if (!p) {
      p = new Promise((resolve) => execFile('reg', ['query', `HKCR\\${OFFICE_APPS[f].progId}\\CurVer`], { windowsHide: true }, (err) => resolve(!err)))
      this.found.set(f, p)
    }
    return p
  }

  async toPdf(f: DocFamily, src: string, out: string): Promise<void> {
    if (!isOffice(f)) throw new Error('Этот формат Office не конвертирует')
    const started: number[] = []
    const title = OFFICE_APPS[f].title
    let ok = false
    let error: { text: string; step: string } | undefined
    const encoded = Buffer.from(exportScript(f, src, out), 'utf16le').toString('base64')
    await runTool({
      cmd: 'powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      timeoutError: `${title} не ответил вовремя — конвертация остановлена`,
      onLine: (line) => {
        let m: { pids?: number[] | number; ok?: boolean; error?: string; step?: string }
        try {
          m = JSON.parse(line) as typeof m
        } catch {
          return
        }
        // (one pid comes as a number, not an array)
        if (m.pids !== undefined) started.push(...[m.pids].flat().filter((x): x is number => typeof x === 'number'))
        if (m.ok) ok = true
        if (m.error) error = { text: m.error.trim(), step: m.step ?? '' }
      },
      // a hung Office of ours goes too (never one the person has open)
      onTimeout: () => started.forEach((pid) => killQuietly(pid)),
    })
    if (ok) return
    if (!error) throw new Error(`${title} не сконвертировал документ`)
    const said = STEP_ERRORS[error.step]?.(title)
    throw new Error(said ? `${said}. ${title}: «${error.text}»` : `${title}: ${error.text}`)
  }
}

function killQuietly(pid: number): void {
  try {
    process.kill(pid)
  } catch {
    // already gone
  }
}
