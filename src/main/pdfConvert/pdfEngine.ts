import { spawn } from 'node:child_process'
import type { DocFamily } from '../../shared/pdfConvert/constants'

/**
 * An engine that turns a document into PDF (Microsoft Office, LibreOffice, Chromium): the families it takes, whether
 * it is on this computer, the conversion of a file into a PDF file.
 */
export interface PdfEngine {
  /** Shown to the person («Microsoft Excel»). */
  name(family: DocFamily): string
  readonly families: readonly DocFamily[]
  available(family: DocFamily): Promise<boolean>
  /** `src` converted into `out` (a PDF file); its error says what went wrong in words. */
  toPdf(family: DocFamily, src: string, out: string): Promise<void>
}

/** How long a conversion may take (Office's first start is slow). */
export const CONVERT_TIMEOUT_MS = 180_000

export interface ToolRun {
  cmd: string
  args: string[]
  /** A line of its output (pids it started, an error…). */
  onLine?: (line: string) => void
  /** Timed out: what else is to go with it (processes it started). */
  onTimeout?: () => void
  timeoutError: string
}

/**
 * A helper program run hidden to its end: its output lines handed over as they come, killed at the time limit;
 * resolves with its exit code.
 */
export function runTool(r: ToolRun): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(r.cmd, r.args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let rest = ''
    const lines = (chunk: Buffer) => {
      rest += chunk.toString('utf8')
      const parts = rest.split(/\r?\n/)
      rest = parts.pop() ?? ''
      for (const l of parts) if (l.trim()) r.onLine?.(l.trim())
    }
    child.stdout.on('data', lines)
    child.stderr.on('data', (d: Buffer) => console.warn('[pdfConvert]', d.toString('utf8').trim()))
    const timer = setTimeout(() => {
      child.kill()
      r.onTimeout?.()
      reject(new Error(r.timeoutError))
    }, CONVERT_TIMEOUT_MS)
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (rest.trim()) r.onLine?.(rest.trim())
      resolve(code ?? 1)
    })
  })
}
