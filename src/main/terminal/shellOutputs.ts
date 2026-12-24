import { execFileSync } from 'node:child_process'

/** An output shown again is this old at most (ms). */
const KEEP_MS = 5000

/** What a `sh(…)` command is run with: the shell program, its folder, the git branch there (another one — another output). */
export interface ShellPlace {
  shell: string
  cwd: string
  branch?: string
}
type Outcome = { text: string } | { error: string }

/**
 * The outputs of the variables' `sh(…)` commands, kept for a moment: each one is a shell started while the main
 * process waits, and the list of the variables is worked out anew at every change of the shell in front. Failures are
 * kept too (one that timed out waited the longest).
 */
export class ShellOutputs {
  private readonly kept = new Map<string, { at: number; outcome: Outcome }>()

  constructor(private readonly run: (command: string, place: ShellPlace) => string = runShell) {}

  /** A command's output (or its error thrown); `reuse` — one worked out a moment ago will do, else it is run now. */
  read(command: string, place: ShellPlace, reuse: boolean): string {
    const key = JSON.stringify([place.shell, place.cwd, place.branch ?? '', command])
    const hit = reuse ? this.kept.get(key) : undefined
    const outcome = hit && Date.now() - hit.at < KEEP_MS ? hit.outcome : this.keep(key, this.outcomeOf(command, place))
    if ('error' in outcome) throw new Error(outcome.error)
    return outcome.text
  }

  private outcomeOf(command: string, place: ShellPlace): Outcome {
    try {
      return { text: this.run(command, place) }
    } catch (e) {
      return { error: `sh(${command}): ${e instanceof Error ? e.message.split('\n')[0] : String(e)}` }
    }
  }
  /** Kept from now on; the ones too old go. */
  private keep(key: string, outcome: Outcome): Outcome {
    const at = Date.now()
    for (const [k, x] of this.kept) if (at - x.at >= KEEP_MS) this.kept.delete(k)
    this.kept.set(key, { at, outcome })
    return outcome
  }
}

/** A command run in a shell of its own, 5 s at most. */
function runShell(command: string, { shell, cwd }: ShellPlace): string {
  return execFileSync(shell, ['-NoProfile', '-NoLogo', '-Command', command], { cwd, timeout: 5000, windowsHide: true, encoding: 'utf8' }).trim()
}
