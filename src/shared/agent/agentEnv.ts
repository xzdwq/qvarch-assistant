/**
 * The environment variables of an agent that runs as a program on this computer (Claude Code…): typed in its profile
 * a line each («ИМЯ=значение» — ANTHROPIC_BASE_URL, a proxy, a model's name…), given to each of its runs on top of the
 * app's own environment. Every turn starts the program anew — a change counts from the next turn.
 */

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * The variables of the lines: «ИМЯ=значение», «export ИМЯ=…» / «set ИМЯ=…» as shells write them, the value quoted or
 * not; blank lines and «#…» skipped, a line not one — left out. A name twice — the last wins.
 */
export function parseEnvLines(text: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of (text ?? '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^(export|set)\s+/i, '')
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const name = line.slice(0, eq).trim()
    if (!NAME.test(name)) continue
    let value = line.slice(eq + 1).trim()
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) value = value.slice(1, -1)
    out[name] = value
  }
  return out
}

/**
 * An environment with variables put over it. A name is matched without its case (Windows keeps «Path», a line may say
 * «PATH»): the variable is replaced, not doubled.
 */
export function withEnv(base: Record<string, string | undefined>, extra: Record<string, string>): Record<string, string | undefined> {
  const out = { ...base }
  for (const [name, value] of Object.entries(extra)) {
    for (const k of Object.keys(out)) if (k !== name && k.toUpperCase() === name.toUpperCase()) delete out[k]
    out[name] = value
  }
  return out
}
