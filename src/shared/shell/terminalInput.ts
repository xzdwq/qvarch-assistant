import type { ShellKind } from './shells'

/**
 * Which server runs need a terminal: a program in the script that asks the person (sudo's password) gets one — the
 * person answers in the block, never a workaround. And how a run without one is told apart when it could not ask.
 */

/** A command that asks the person on a terminal: the options that make it not ask, the options that take a value. */
interface AskingCommand {
  /** Short options that keep it from asking (a password read from stdin, an askpass program, never asking). */
  quietShort: string
  quietLong: readonly string[]
  /** Short options followed by their value (`-u root`): the value is not an option to look at. */
  valueShort: string
  valueLong: readonly string[]
}

/** The commands that ask for a password on a terminal (by their name in the script). */
const ASKING_COMMANDS: Readonly<Record<string, AskingCommand>> = {
  sudo: {
    quietShort: 'nSA',
    quietLong: ['--non-interactive', '--stdin', '--askpass'],
    valueShort: 'ugpCDrtTUhR',
    valueLong: ['--user', '--group', '--prompt', '--close-from', '--chdir', '--role', '--type', '--command-timeout', '--other-user', '--host', '--chroot'],
  },
  su: { quietShort: '', quietLong: [], valueShort: 'cgGsw', valueLong: ['--command', '--group', '--supp-group', '--shell', '--whitelist-environment'] },
}

/** A command word: at a line's start or after what starts a command (; & | ( ` { ! or a space). */
const COMMAND_AT = new RegExp(`(?:^|[\\s;&|(\`{!])(${Object.keys(ASKING_COMMANDS).join('|')})(?=\\s|$)`, 'g')
/** What ends a command's words. */
const COMMAND_END = /[;&|)`]/

/** The script's lines as the shell reads them: continued lines joined, comments left out. */
function logicalLines(script: string): string[] {
  return script
    .replace(/\\\r?\n/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/(^|\s)#.*$/, ''))
}

/** Whether `words` (what follows the command) keep it from asking: its options read up to the first other word. */
function quietOptions(cmd: AskingCommand, words: readonly string[]): boolean {
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w === '--' || !w.startsWith('-') || w === '-') return false
    if (w.startsWith('--')) {
      const [name, value] = w.split('=', 2)
      if (cmd.quietLong.includes(name)) return true
      if (value === undefined && cmd.valueLong.includes(name)) i++
      continue
    }
    // a cluster of short options (-nS, -iu root): a value option ends it, its value is the rest or the next word
    for (let k = 1; k < w.length; k++) {
      if (cmd.quietShort.includes(w[k])) return true
      if (cmd.valueShort.includes(w[k])) {
        if (k === w.length - 1) i++
        break
      }
    }
  }
  return false
}

/**
 * Whether a bash script runs a command that asks the person for a password on a terminal (sudo without -n / -S / -A,
 * su). A word only mentioned (`echo sudo`) counts too: a terminal then only joins the output's streams — harmless.
 */
export function asksPersonForInput(script: string): boolean {
  for (const line of logicalLines(script)) {
    for (const m of line.matchAll(COMMAND_AT)) {
      const rest = line.slice(m.index! + m[0].length)
      const end = rest.search(COMMAND_END)
      const words = (end < 0 ? rest : rest.slice(0, end)).split(/\s+/).filter(Boolean)
      if (!quietOptions(ASKING_COMMANDS[m[1]], words)) return true
    }
  }
  return false
}

/**
 * Whether a run goes in a terminal (as `ssh -t`): bash on a server only — when its block asks for one (`tty`), or its
 * script runs a command that asks the person (then the person answers in the block, whatever the block's line says).
 */
export function runsInTerminal(run: { kind: ShellKind | undefined; ssh?: string; tty?: boolean; script: string }): boolean {
  return !!run.ssh && run.kind === 'bash' && (!!run.tty || asksPersonForInput(run.script))
}

/** What a program says when it had to ask the person but had no terminal to ask on. */
const NO_TERMINAL_REFUSALS: readonly RegExp[] = [
  /sudo: a password is required/i,
  /sudo: a terminal is required to read the password/i,
  /sudo: no tty present and no askpass program specified/i,
  /sudo: no password was provided/i,
  /su: must be run from a terminal/i,
]

/** Whether a run failed because a program had to ask the person and could not (no terminal). */
export const refusedWithoutTerminal = (output: string): boolean => NO_TERMINAL_REFUSALS.some((re) => re.test(output))

/** Told with such a failure: what it needs — never a way around the question. */
export const NO_TERMINAL_HINT =
  'Команде нужен ответ человека (пароль), а блок запущен без терминала — ввести его некуда. Нужен терминал: флаг tty в строке блока и sudo без -n / -S — тогда пароль вводится в поле блока. Обходить запрос пароля нельзя.'
