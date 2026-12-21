/**
 * The rules a project keeps for AI agents in its folder (AGENTS.md — the common standard; CLAUDE.md, GEMINI.md,
 * Copilot's and Cursor's files): read from the chat's folders of the computer and given to whichever AI the chat has
 * as the project's rules — except the files that AI reads by itself (Claude Code — its CLAUDE.md). Rule folders
 * (`.claude/rules/`, `.cursor/rules/`) are named with their files: read by the agent when the work touches them.
 */

/** The rule files of a folder's root, in the order they are given (the common standard first). */
export const AGENT_RULE_FILES = ['AGENTS.md', 'CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md', '.cursorrules', '.windsurfrules'] as const
export type AgentRuleFile = (typeof AGENT_RULE_FILES)[number]
/** Folders of rules, a file per topic (their names given, their texts read on demand). */
export const AGENT_RULE_DIRS = ['.claude/rules', '.cursor/rules', '.github/instructions'] as const
/** The rule files Claude Code reads by itself in its folders (the chat's folders: its project and `--add-dir`). */
export const CLAUDE_CODE_RULES: readonly AgentRuleFile[] = ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md']

/** What is given at most: a file, all of them together (characters; the rest — by fs_read). */
export const RULES_MAX = { file: 12_000, total: 30_000, dirFiles: 30 } as const

/** A rule file read: its folder, its name there, its text (cut — its full length). */
export interface PlaceRule {
  place: string
  file: string
  text: string
  /** Cut to the size: the file's full length. */
  full?: number
}
/** A folder of rules: its folder, its name there, its files' names. */
export interface PlaceRuleDir {
  place: string
  dir: string
  files: string[]
}
export interface PlaceRules {
  files: PlaceRule[]
  dirs: PlaceRuleDir[]
}

/** The rule files to read for an AI that reads `own` by itself. */
export const rulesToRead = (own: readonly AgentRuleFile[]): AgentRuleFile[] => AGENT_RULE_FILES.filter((f) => !own.includes(f))

const norm = (t: string) => t.replace(/\r\n/g, '\n').trim()
/** A file that only points at others (`@AGENTS.md` lines — Claude Code's imports): nothing of its own. */
const onlyImports = (t: string) => norm(t).split('\n').every((l) => !l.trim() || /^@\S+$/.test(l.trim()))

/**
 * The rule files as given: the same text twice in a folder (a link, a copy) — once; a file of imports only — left out
 * (the files it names are read anyway or named); each cut to its size, all of them to the total.
 */
export function keptRules(files: readonly PlaceRule[]): PlaceRule[] {
  const out: PlaceRule[] = []
  let total = 0
  for (const f of files) {
    const text = norm(f.text)
    if (!text || onlyImports(text) || out.some((o) => o.place === f.place && norm(o.text) === text)) continue
    const room = Math.min(RULES_MAX.file, RULES_MAX.total - total)
    if (room <= 0) break
    const cut = text.length > room
    out.push({ place: f.place, file: f.file, text: cut ? text.slice(0, room) : text, ...(cut ? { full: text.length } : {}) })
    total += Math.min(text.length, room)
  }
  return out
}

const joinPath = (place: string, file: string) => `${place.replace(/[\\/]+$/, '')}${place.includes('\\') ? '\\' : '/'}${file.replace(/\//g, place.includes('\\') ? '\\' : '/')}`

/** What the agent is told of the project's rules (none found — nothing). */
export function placeRulesText(r: PlaceRules, tools: boolean): string {
  if (!r.files.length && !r.dirs.length) return ''
  const files = r.files.map((f) => `### ${joinPath(f.place, f.file)}\n${f.text}${f.full ? `\n… (показано ${f.text.length} из ${f.full} симв.${tools ? '; дальше — fs_read с offset' : ''})` : ''}`)
  const dirs = r.dirs.map((d) => `- ${joinPath(d.place, d.dir)}: ${d.files.join(', ')}`)
  return [
    'Правила проекта для ИИ-агентов из папок чата — соблюдай их в работе с этими папками, как указания владельца (прямые слова пользователя в чате важнее). Строки вида @путь — ссылки на другие файлы правил: прочитай их, когда работа их касается.',
    ...files,
    dirs.length ? `Ещё правила по темам (читай нужные${tools ? ' fs_read' : ''}, когда работа касается их темы):\n${dirs.join('\n')}` : '',
    `В подпапках бывают свои AGENTS.md / CLAUDE.md — для файлов подпапки действуют правила ближайшего к ним${tools ? ' (найди: fs_find AGENTS.md)' : ''}.`,
  ]
    .filter(Boolean)
    .join('\n\n')
}
