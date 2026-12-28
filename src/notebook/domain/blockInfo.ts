/**
 * The info line of a fenced block (```lang key=value flag …): what a runnable block is and how it runs.
 *
 *   ```http name=login              a request (the .http format of JetBrains / VS Code REST Client)
 *   ```http login=browser           sent in the name of whoever is signed in in the built-in browser (GraphQL — so by
 *                                   itself; login=none — not)
 *   ```http live                    an SSE / WebSocket one, run by hand, listened to till it is stopped
 *   ```js run on=ws                 run by itself each time the note's `ws` changes (a stream — by every message)
 *   ```http env=Test            its {{ variables }} from that environment of the HTTP section
 *   ```ts run name=total            code run apart from the app; its return value published as `total`
 *   ```ts lib                       shared functions put before every code block of the note
 *   ```ts playwright name=shot      a browser scenario (flags: headed, notrace, session, browser=chrome;
 *                                   browser=qvarch — the app's own, in=browser — in the note's browser «browser»)
 *   ```json name=items              data, published as soon as it parses
 *   ```json ref=login.body          a value of the note's context, shown live
 *   ```sql db=main name=rows        a read-only database query
 *   ```md template name=text        Markdown with {{ values }}, published filled
 *   ```json name=keys hide=password  what it gives, its `password` fields hidden from the AI (`hide` — all of it)
 */
import { keepOf } from './emits'
import { isShellAsk, type ShellAsk } from '../../shared/shell/trust'
import { hideMd, parseHide } from '../../shared/notebook/hiddenFields'
import type { BlockKind } from './blockSpec'

/**
 * Where a value of the note's context came from (a block kind, set() of code, the browser component); `run` — what
 * started «Выполнить всё» (its `trigger`).
 */
export type ValueSource = BlockKind | 'set' | 'run'
/** The values the note's text itself gives (data, a table): nothing to clear — they come back from the text at once. */
export const TEXT_VALUE_SOURCES: ReadonlySet<ValueSource> = new Set<ValueSource>(['data', 'table'])
/** The value «Выполнить всё» gives of what started it (by hand, by the AI, by a schedule) — no block may take its name. */
export const TRIGGER_NAME = 'trigger'

/**
 * The browsers a Playwright block can drive: installed ones (Chromium — if it was downloaded), or the app's own
 * (qvarch: a tab of the Браузер section, or a browser in the note — `in=`).
 */
export const PW_BROWSERS = ['msedge', 'chrome', 'chromium', 'qvarch'] as const
export type PwBrowser = (typeof PW_BROWSERS)[number]
/** The app's own browser: its page is lent to the run (not a browser started for it). */
export const PW_OWN_BROWSER = 'qvarch' satisfies PwBrowser

/** How a block inside a loop shows its results: gathered into one (acc) or each pass apart (each). */
export const LOOP_OUT_MODES = ['acc', 'each'] as const
export type LoopOutMode = (typeof LOOP_OUT_MODES)[number]
/** How a data value may be shown other than as JSON. */
const DATA_VIEWS = ['table'] as const
export type DataView = (typeof DATA_VIEWS)[number]

/** Whose sign-in a request goes with when it has no authorization of its own. */
export const HTTP_LOGINS = ['browser', 'none'] as const
export type HttpLogin = (typeof HTTP_LOGINS)[number]

/** One of a set of names (a guard for a value read from text). */
const oneOf = <T extends string>(set: readonly T[], v: string): v is T => (set as readonly string[]).includes(v)

export interface BlockInfo {
  lang: string
  name?: string
  ref?: string
  run: boolean
  /** Shared functions: put before every code block of the note (not run alone). */
  lib: boolean
  /** Seconds a code block may run (default 30; a Playwright one — 120). */
  timeout?: number
  /** A Playwright scenario (```ts playwright). */
  pw?: boolean
  /** Playwright: the browser's window shown. */
  headed?: boolean
  /** Playwright: no trace kept. */
  notrace?: boolean
  /** Playwright: which browser (default msedge). */
  browser?: PwBrowser
  /** Playwright in the app's own browser: the note's browser block (by its name) it runs in — none: the Браузер section. */
  in?: string
  /** Its error does not stop «Выполнить всё» (a check expected to fail, a flaky one). */
  soft?: boolean
  /** Left out of the batch runs («Выполнить всё», a loop's passes, a call): it runs only when started by itself. */
  skip?: boolean
  /** Playwright: the Браузер section's sign-ins (its cookies) — a site entered there (SSO too) is entered here. */
  session?: boolean
  /** A database query (```sql db=…): the connection's name (its settings — in «Базы данных», not in the note). */
  db?: string
  /** A text by a template (```md template): Markdown with {{ values }} — published as the text filled. */
  template?: boolean
  /** A text by a template sent, filled, into the note's chat (an `@ИИ · …` in it calls that AI) — each run. */
  chat?: boolean
  /** The head of a loop (```js loop, right under <!-- qa:loop -->). */
  loop?: boolean
  /** Inside a loop — how its results are shown: one at a time (none), gathered into one (acc), each apart (each). */
  out?: LoopOutMode
  /** A data value shown as a table (```json ref=rows view=table). */
  view?: DataView
  /** An unnamed runnable block's own id (its results are kept by it — not by its line, which moves). */
  id?: string
  /** What its emit() gathers goes on from the last run: its last N items / lines (none — every run anew). */
  keep?: number
  /** The height of what a block shows under its text (its result, an answer, a query's rows), px — as its edge was dragged. */
  h?: number
  /** A shell block: the folder it starts in (this PC; no spaces — the info line splits on them). */
  cwd?: string
  /** A shell block: the saved SSH session it runs on (none — this PC). */
  ssh?: string
  /** A shell block: only the output lines matching `/pattern/flags` are kept (their groups — `matches`). */
  match?: string
  /** A shell block: when its script is asked about before running (shared/shell/trust.ts). */
  ask?: ShellAsk
  /** A shell block on a server: run in a terminal (as `ssh -t`) — a program may ask, the person answers (sudo). */
  tty?: boolean
  /** A «Значение» block: shows its value as it grows while its run goes on (else — once the run is over). */
  watch?: boolean
  /** What it gives is hidden from the AI (and masked on screen): these fields (shared/notebook/hiddenFields), [] — all of it. */
  hide?: string[]
  /** Run by these values of the note: each time one of them changes (engine/reactions). */
  on?: string[]
  /** A request that streams, run by hand: listened to till it is stopped (else — `timeout`, or a default). */
  live?: boolean
  /** A request: the HTTP section's environment its variables come from, by name (none — the one picked there). */
  env?: string
  /** A request: the built-in browser's sign-in taken or not (none — a GraphQL one takes it, any other does not). */
  login?: HttpLogin
}

/** A text in the info line (a folder, an environment): its spaces as %20 (the line splits on them), a % as %25. */
const wordMd = (p: string) => p.replace(/%/g, '%25').replace(/ /g, '%20')
const wordOf = (v: string) => v.replace(/%20/g, ' ').replace(/%25/g, '%')

/** A shell block's `match=` as a pattern (`/source/flags`, a valid regex), else none. */
export function matchOf(v: string | undefined): { source: string; flags: string } | undefined {
  const m = v ? /^\/(.+)\/([dgimsuy]*)$/.exec(v) : null
  if (!m) return undefined
  try {
    new RegExp(m[1], m[2])
    return { source: m[1], flags: m[2] }
  } catch {
    return undefined
  }
}
/** A block's shown part's height within these bounds, px. */
export const BLOCK_H = { min: 200, max: 2400 } as const
/** A height as written, within the bounds (none — not a number). */
export const shownHeight = (v: string): number | undefined => (Number(v) > 0 ? Math.round(Math.min(BLOCK_H.max, Math.max(BLOCK_H.min, Number(v)))) : undefined)

/** A block's own id: eight small letters and digits. */
const BLOCK_ID = /^[a-z0-9]{8}$/

/** The flags an info line may carry (a word without `=`), each setting its field to true. */
const FLAGS = new Map<string, keyof BlockInfo>([
  ['run', 'run'],
  ['lib', 'lib'],
  ['playwright', 'pw'],
  ['pw', 'pw'],
  ['headed', 'headed'],
  ['notrace', 'notrace'],
  ['soft', 'soft'],
  ['tty', 'tty'],
  ['watch', 'watch'],
  ['skip', 'skip'],
  ['session', 'session'],
  ['template', 'template'],
  ['chat', 'chat'],
  ['loop', 'loop'],
  ['live', 'live'],
])

/** The `key=value` words an info line may carry, each writing its field when the value fits it. */
const SETTINGS: Record<string, (out: BlockInfo, v: string) => void> = {
  name: (out, v) => {
    if (isName(v)) out.name = v
  },
  ref: (out, v) => {
    out.ref = v
  },
  db: (out, v) => {
    out.db = v
  },
  out: (out, v) => {
    if (oneOf(LOOP_OUT_MODES, v)) out.out = v
  },
  view: (out, v) => {
    if (oneOf(DATA_VIEWS, v)) out.view = v
  },
  timeout: (out, v) => {
    if (Number(v) > 0) out.timeout = Math.min(3600, Number(v))
  },
  browser: (out, v) => {
    if (oneOf(PW_BROWSERS, v)) out.browser = v
  },
  on: (out, v) => {
    const names = [...new Set(v.split(',').filter(isName))]
    if (names.length) out.on = names
  },
  in: (out, v) => {
    if (isName(v)) out.in = v
  },
  id: (out, v) => {
    if (BLOCK_ID.test(v)) out.id = v
  },
  h: (out, v) => {
    out.h = shownHeight(v) ?? out.h
  },
  keep: (out, v) => {
    out.keep = keepOf(v) ?? out.keep
  },
  cwd: (out, v) => {
    if (v) out.cwd = wordOf(v)
  },
  env: (out, v) => {
    if (v) out.env = wordOf(v)
  },
  login: (out, v) => {
    if (oneOf(HTTP_LOGINS, v)) out.login = v
  },
  ssh: (out, v) => {
    if (v) out.ssh = v
  },
  match: (out, v) => {
    if (matchOf(v)) out.match = v
  },
  ask: (out, v) => {
    if (isShellAsk(v)) out.ask = v
  },
  hide: (out, v) => {
    out.hide = parseHide(v)
  },
}
/** Settings that may stand alone, as a word (`hide` — `hide=` with nothing: all of it). */
const BARE_SETTINGS = new Set(['hide'])

/** Parses an info line: `lang key=value flag …` (unknown words are ignored). */
export function parseInfo(info: string): BlockInfo {
  const parts = info.trim().split(/\s+/).filter(Boolean)
  const out: BlockInfo = { lang: (parts.shift() ?? '').toLowerCase(), run: false, lib: false }
  for (const p of parts) {
    const m = /^([\w-]+)=(.*)$/.exec(p)
    if (!m && BARE_SETTINGS.has(p)) SETTINGS[p](out, '')
    if (!m) {
      const flag = FLAGS.get(p)
      if (flag) (out as unknown as Record<string, unknown>)[flag] = true
      continue
    }
    const [, k, v] = m
    if (Object.hasOwn(SETTINGS, k)) SETTINGS[k](out, v)
  }
  return out
}

/** A name a block may publish under: a JS identifier, not one the runners give themselves. */
export const isName = (s: string) => /^[A-Za-z_$][\w$]*$/.test(s) && !RESERVED_NAMES.has(s)
const RESERVED_NAMES = new Set([TRIGGER_NAME, 'ctx', 'runs', 'set', 'body', 'loop','console', 'page', 'context', 'browser', 'expect', 'step', 'devices', 'await', 'return', 'function', 'class', 'const', 'let', 'var', 'new', 'this', 'import', 'export', 'default', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'try', 'catch', 'finally', 'throw', 'typeof', 'instanceof', 'in', 'of', 'delete', 'void', 'yield', 'null', 'true', 'false', 'undefined'])

/** Writes an info line back (a stable order of its words; defaults left out). */
export function infoMd(i: BlockInfo): string {
  return [
    i.lang,
    i.template ? 'template' : '',
    i.template && i.chat ? 'chat' : '',
    i.loop ? 'loop' : '',
    i.pw ? 'playwright' : '',
    i.run && !i.pw ? 'run' : '',
    i.lib ? 'lib' : '',
    i.db !== undefined ? `db=${i.db}` : '',
    i.name ? `name=${i.name}` : '',
    i.env ? `env=${wordMd(i.env)}` : '',
    i.login ? `login=${i.login}` : '',
    i.on?.length ? `on=${i.on.join(',')}` : '',
    i.live ? 'live' : '',
    i.ssh ? `ssh=${i.ssh}` : '',
    i.cwd ? `cwd=${wordMd(i.cwd)}` : '',
    i.match ? `match=${i.match}` : '',
    i.ask && i.ask !== 'auto' ? `ask=${i.ask}` : '',
    i.tty ? 'tty' : '',
    i.hide ? hideMd(i.hide) : '',
    i.ref !== undefined ? `ref=${i.ref}` : '',
    i.ref !== undefined && i.watch ? 'watch' : '',
    i.view ? `view=${i.view}` : '',
    i.pw && i.browser && i.browser !== 'msedge' ? `browser=${i.browser}` : '',
    i.pw && i.browser === PW_OWN_BROWSER && i.in ? `in=${i.in}` : '',
    i.pw && i.headed ? 'headed' : '',
    i.pw && i.notrace ? 'notrace' : '',
    i.pw && i.session ? 'session' : '',
    i.soft ? 'soft' : '',
    i.skip ? 'skip' : '',
    i.timeout ? `timeout=${i.timeout}` : '',
    i.out ? `out=${i.out}` : '',
    i.id ? `id=${i.id}` : '',
    i.h ? `h=${i.h}` : '',
    i.keep ? `keep=${i.keep}` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** The languages a code / Playwright block may be written in. */
export const CODE_LANGS = ['js', 'javascript', 'ts', 'typescript'] as const
export const isCodeLang = (lang: string) => oneOf(CODE_LANGS, lang)
/** A code language is TypeScript (its types are cut away before it runs). */
export const isTsLang = (lang: string) => lang.startsWith('t')
