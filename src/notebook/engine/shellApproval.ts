/**
 * What a shell block's run needs from the window: the person's say on a script not approved yet, and a password for
 * an SSH session that needs one. The notebook screen registers both; without it — refused / not connected.
 */

/** A script waiting for the person's say. */
export interface ShellApprovalAsk {
  notePath: string
  /** The block's name or its key (shown). */
  block: string
  lang: string
  script: string
  /** The SSH session it runs on (none — this PC). */
  ssh?: string
  /** Why it is asked: not approved yet (changed by someone else), or the block asks before every run. */
  why: 'new' | 'always'
}
export const SHELL_ANSWERS = ['always', 'once', 'no', 'timeout'] as const
export type ShellAnswer = (typeof SHELL_ANSWERS)[number]

/** How long a run waits for the person (a schedule in a hidden window waits for them to come). */
export const APPROVAL_WAIT_MS = 10 * 60_000

/** A password typed for an SSH session (`save` — kept for next time). */
export interface SshPassword {
  password: string
  save: boolean
}
/** How a run asks for an SSH password: `reason` — why (none kept, did not fit); none — not given; `signal` — taken back. */
export type SshPasswordAsk = (reason: string, signal: AbortSignal) => Promise<SshPassword | undefined>
export const SSH_SIGN_INS = ['connected', 'cancelled', 'timeout'] as const
export type SshSignIn = (typeof SSH_SIGN_INS)[number]

/** The window's way to ask: the question goes away when `signal` aborts (stopped, timed out). */
let approver: ((ask: ShellApprovalAsk, signal: AbortSignal) => Promise<Exclude<ShellAnswer, 'timeout'>>) | undefined
/** The window's way to connect: a password asked by `ask` as long as one is needed; false — none given. */
let connector: ((sessionId: string, ask: (reason: string) => Promise<SshPassword | undefined>) => Promise<boolean>) | undefined
/** The questions waiting, by the run's slot (its «Стоп» takes the question back). */
const waiting = new Map<string, () => void>()

export const setShellApprover = (fn: typeof approver) => void (approver = fn)
export const setSshConnector = (fn: typeof connector) => void (connector = fn)

/**
 * The person's say on a script (no window to ask — no; no answer in time — timeout, the question taken back; the run
 * stopped meanwhile — no, the question taken back).
 */
export function askShellApproval(ask: ShellApprovalAsk, slot: string, waitMs = APPROVAL_WAIT_MS): Promise<ShellAnswer> {
  if (!approver) return Promise.resolve('no')
  waiting.get(slot)?.()
  const ctl = new AbortController()
  return new Promise<ShellAnswer>((done) => {
    let over = false
    const finish = (a: ShellAnswer) => {
      if (over) return
      over = true
      clearTimeout(timer)
      if (waiting.get(slot) === cancel) waiting.delete(slot)
      if (a === 'timeout' || a === 'no') ctl.abort()
      done(a)
    }
    const cancel = () => finish('no')
    waiting.set(slot, cancel)
    const timer = setTimeout(() => finish('timeout'), waitMs)
    void approver!(ask, ctl.signal).then(finish, () => finish('no'))
  })
}
/** A run stopped while its question waits (the script's approval, an SSH password): the answer is no, it goes away. */
export const cancelShellApproval = (slot: string) => waiting.get(slot)?.()

/**
 * An SSH session's connection made for a run: a password asked by `ask` (in the run's block) as long as one is needed.
 * The run's «Стоп» takes the question back (cancelled); no password in `waitMs` — timeout; no window — cancelled.
 * Another failure (no network, the server's key refused) — thrown, as the connector tells it.
 */
export function connectSsh(sessionId: string, slot: string, ask: SshPasswordAsk, waitMs = APPROVAL_WAIT_MS): Promise<SshSignIn> {
  if (!connector) return Promise.resolve('cancelled')
  waiting.get(slot)?.()
  const ctl = new AbortController()
  let why: Exclude<SshSignIn, 'connected'> = 'cancelled'
  const cancel = () => ctl.abort()
  waiting.set(slot, cancel)
  const timer = setTimeout(() => ((why = 'timeout'), ctl.abort()), waitMs)
  // (a question taken back answers «none» at once: the connector stops asking)
  const asked = (reason: string) => (ctl.signal.aborted ? Promise.resolve(undefined) : ask(reason, ctl.signal))
  return connector(sessionId, asked)
    .then((ok): SshSignIn => (ok && !ctl.signal.aborted ? 'connected' : why))
    .finally(() => {
      clearTimeout(timer)
      if (waiting.get(slot) === cancel) waiting.delete(slot)
    })
}
