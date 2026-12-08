import { fieldOfLines, withBodyField } from '../../domain/fence'
import { TRIGGER_NAME } from '../../domain/blockInfo'

/**
 * «Значения заметки» (```values): another note's values taken into this one — that note run first (its text never
 * changed: only its results), or its last results as they are. Its settings are lines of its body:
 *
 *   ```values name=esb
 *   from: [[ESB data]]      the note (a link, or its path)
 *   run: all                all — run it first (the default); last — its last results, not run
 *   ```
 *
 * Published under the block's name as one object: {{ esb.employees.body }}, in code — esb.employees.body.
 */
export const VALUES_RUN_MODES = ['all', 'last'] as const
export type ValuesRunMode = (typeof VALUES_RUN_MODES)[number]
export interface ValuesSettings {
  /** The note as written (the link's target: a name or a path; none — not chosen). */
  from: string
  run: ValuesRunMode
}
export const VALUES_KEYS = ['from', 'run'] as const satisfies ReadonlyArray<keyof ValuesSettings>
export type ValuesKey = (typeof VALUES_KEYS)[number]

/** A note's link or path as its target: `[[ESB data]]`, `[[test/ESB data|ESB]]`, `test/ESB data.md` → the name / path. */
export function linkTarget(v: string): string {
  const inner = /^\s*\[\[([^\]\n]*)\]\]\s*$/.exec(v)?.[1] ?? v
  return inner.split('|')[0].split('#')[0].trim()
}

/** A block's settings from its body (a missing or wrong one — its default). */
export function valuesOf(body: string): ValuesSettings {
  const lines = body.split('\n')
  const run = fieldOfLines(lines, 'run').toLowerCase()
  return { from: linkTarget(fieldOfLines(lines, 'from')), run: (VALUES_RUN_MODES as readonly string[]).includes(run) ? (run as ValuesRunMode) : 'all' }
}
const DEFAULTS: Partial<Record<ValuesKey, string>> = { run: 'all' }
/** A block's body with a setting changed (the note written as a link; a default or an empty one — its line away). */
export function withValues(body: string, key: ValuesKey, value: string): string {
  const v = key === 'from' && value.trim() ? `[[${linkTarget(value)}]]` : value.trim()
  const src = withBodyField(`\n${body}\n`, key, v === DEFAULTS[key] ? '' : v)
  return src.split('\n').slice(1, -1).join('\n')
}
/** A new block taking a note's values. */
export const valuesMd = (name: string, from = ''): string => `\`\`\`values name=${name}\nfrom: ${from ? `[[${linkTarget(from)}]]` : ''}\n\`\`\``

/**
 * Why the note may not be taken (none — it may): this note itself, or one whose run is already asking for this one
 * (`via` — the notes whose values blocks led here: a note in it again would wait for itself).
 */
export function valuesRefusal(source: string, here: string, via: readonly string[] = []): string | undefined {
  if (source === here) return 'Нельзя взять значения своей же заметки — они и так доступны по именам'
  if (via.includes(source)) return `Цикл: ${[...via, here, source].join(' → ')} — заметки берут значения друг у друга`
  return undefined
}

/** A note's values as one object (its blocks' names → their values; what started its run left out). */
export function valuesObject(ctx: Readonly<Record<string, { value: unknown }>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(ctx).filter(([k]) => k !== TRIGGER_NAME).map(([k, v]) => [k, v.value]))
}
