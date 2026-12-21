import type { ShellValue } from '../shell/output'
import type { PasswordInfo } from '../browser'
import type { LoopJob, LoopResult, PassResult } from '../../notebook/domain/loop'
import type { EmitBatch } from '../../notebook/domain/emits'
import type { NoteRunFrame, PwJob, PwResult, PwStep } from '../runner/pwJob'

type RunLog = { level: 'log' | 'info' | 'warn' | 'error'; text: string }

/** The notebook's runs: saved results, code / shell / loop / Playwright in processes of their own, a note's browser. */
export interface QaRunnersApi {
  /** A runnable note's saved runs (JSON), or undefined. */
  runLoad(path: string): Promise<string | undefined>
  runSave(path: string, json: string): Promise<void>
  /** A code block run in a process of its own (killed by runCodeStop / its time limit). */
  runCode(runId: string, job: { code: string; ts: boolean; libs: Array<{ code: string; ts: boolean }>; ctx: Record<string, unknown>; runs?: Record<string, unknown>; timeoutSec?: number }): Promise<{ ok: boolean; value?: unknown; hasValue?: boolean; sets?: Record<string, unknown>; logs: RunLog[]; error?: string; ms: number; emits?: number }>
  runCodeStop(runId: string): void
  /** A shell block's script: on this PC, or on a saved SSH session's server (`ssh`); its output gathered. */
  runShell(runId: string, job: { lang: string; script: string; env: Record<string, string>; cwd?: string; ssh?: string; tty?: boolean; match?: { source: string; flags: string }; timeoutSec?: number }): Promise<{ ok: boolean; value?: ShellValue; error?: string; ms: number }>
  runShellStop(runId: string): void
  /** The person's answer to a shell run in a terminal (`tty` — sudo's password…), sent as typed. */
  runShellInput(runId: string, text: string): void
  /** A shell run's output as it comes (batches). */
  onShellOut(cb: (runId: string, stream: 'out' | 'err', chunk: string) => void): () => void
  /** A terminal run waits for the person's answer (what it asked — sudo's password…), or goes on again (''). */
  onShellWait(cb: (runId: string, prompt: string) => void): () => void
  /** A shell block's script: its fingerprint (main hashes it) and whether it was approved before (runs without asking). */
  shellTrust(script: { notePath: string; infoLine: string; body: string }): Promise<{ fingerprint: string; approved: boolean }>
  shellApprove(fingerprint: string): Promise<void>
  /** A loop's head run in a process of its own: each pass it asks for comes as onLoopPass, answered by runLoopPass. */
  runLoop(runId: string, job: LoopJob & { timeoutSec: number }): Promise<LoopResult>
  runLoopPass(runId: string, n: number, result: PassResult): void
  runLoopStop(runId: string): void
  onLoopPass(cb: (runId: string, n: number, vars: Record<string, unknown>) => void): () => void
  /** A Playwright block run in a process of its own; its files go to the note's runs (vault/.runs/<note>/<key>). */
  runPw(runId: string, job: PwJob): Promise<PwResult>
  runPwStop(runId: string): void
  /** The steps of a Playwright run going on. */
  onPwProgress(cb: (runId: string, steps: PwStep[]) => void): () => void
  /** A note's browser's run going on apart from the screen: its page as it is now (its component shows it). */
  onNoteRunFrame(cb: (f: NoteRunFrame) => void): () => void
  /** A run's emit() parts as they come (code, a scenario, a loop's head): numbered batches, in order. */
  onRunEmit(cb: (runId: string, batch: EmitBatch) => void): () => void
  /** A file of a block's last run (a screenshot). */
  runFile(path: string, key: string, name: string): Promise<Uint8Array>
  /** The block's trace opened in Trace Viewer (the app's browser). */
  pwTrace(path: string, key: string): Promise<void>
  /** The block's Allure results folder shown in Explorer. */
  pwAllure(path: string, key: string): void
  /** A note's browser tab (a webview, by its webContents id): its requests listened to, or no more. */
  nbNet(id: number, on: boolean, preserve?: boolean): Promise<void>
  nbNetClear(id: number): Promise<void>
  /** A note's browser tab's network held back (`network` — the block's `network:` text; '' — let go). */
  nbThrottle(id: number, network: string): Promise<void>
  /** A note's browser tab (its webview id): the saved logins of its page's site — without the passwords. */
  nbPwLogins(id: number): Promise<PasswordInfo[]>
  /** A saved login typed into the tab's sign-in form (the page must be that site). */
  nbPwFill(id: number, loginId: string): Promise<void>
  /** A scenario recorded in a note's browser tab (a webview, by its webContents id; `name` — the browser block's). */
  nbPwRec(id: number, note: string, key: string, name: string): Promise<void>
  /** A note's browser news: open (a page asked for a new window), net (a tab's requests). */
  onNoteBrowser(cb: (type: string, payload: unknown) => void): () => void
}
