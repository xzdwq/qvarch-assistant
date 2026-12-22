/** The notebook's queries: a library to take one from (each ```sql block — a query to a database or a plain one), their titles. */

/** A query of the notebook: where it is (a note in a folder, its line), what it is called, its connection, its text. */
export interface SqlTemplate {
  /** The note (vault-relative, with its folders). */
  path: string
  line: number
  title: string
  /** The block's own name (what it publishes). */
  name?: string
  /** Its connection (a plain ```sql block — none: ''). */
  db: string
  sql: string
  /** The first table it reads (`from …`), to tell the queries apart. */
  from?: string
}
/** A query's title: its first line when that is a comment («-- Аналоги продукта»). */
export function sqlTitle(body: string): string | undefined {
  const first = body.split('\n').find((l) => l.trim())
  const m = first && /^\s*--\s*(.+?)\s*$/.exec(first)
  return m ? m[1] : undefined
}
/** The query's body with its title set (the first comment line written, replaced or taken away). */
export function withTitle(body: string, title: string): string {
  const lines = body.split('\n')
  const at = lines.findIndex((l) => l.trim())
  const has = at >= 0 && /^\s*--/.test(lines[at])
  const t = title.trim().replace(/\n/g, ' ')
  if (has) t ? (lines[at] = `-- ${t}`) : lines.splice(at, 1)
  else if (t) lines.unshift(`-- ${t}`)
  return lines.join('\n')
}

/** (a part of a table's name: quoted — "…", `…`, […] — or a word) */
const NAME_PART = String.raw`(?:"[^"\n]+"|\x60[^\x60\n]+\x60|\[[^\]\n]+\]|[\p{L}_][\p{L}\p{N}_$]*)`
const FROM_TABLE = new RegExp(String.raw`\bfrom\s+(${NAME_PART}(?:\s*\.\s*${NAME_PART})*)`, 'iu')
/**
 * The first table a query reads: the first `from <name>` (a subquery's `from (` passed — its own `from` comes next);
 * comments, strings and the note's values ({{…}}) are not looked into. A recursive or windowed query, several
 * `from` — the first met is enough to tell the query.
 */
export function sqlFromTable(sql: string): string | undefined {
  // (one pass: whichever starts first wins — a «--» in a string, a «'» in a comment)
  const plain = sql.replace(/\/\*[\s\S]*?(?:\*\/|$)|--[^\n]*|'(?:[^']|'')*'?|\{\{[\s\S]*?\}\}/g, ' ')
  return FROM_TABLE.exec(plain)?.[1].replace(/\s*\.\s*/g, '.')
}

/** The words of a plain ```sql block's info line that are not settings: its display name («```sql Активные сотрудники»). */
const bareName = (info: string) =>
  info
    .trim()
    .split(/\s+/)
    .filter((w) => w && !w.includes('='))
    .join(' ') || undefined

/** Every ```sql block of a note: a query to a database (db=…) and a plain one (its name — the info line's words). */
export function sqlTemplates(path: string, text: string): SqlTemplate[] {
  const out: SqlTemplate[] = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,}|~{3,})\s*sql(?![\w-])(.*)$/i.exec(lines[i])
    if (!m) continue
    const db = /(?:^|\s)db=(\S*)/.exec(m[2])
    let j = i + 1
    while (j < lines.length && !lines[j].startsWith(m[1])) j++
    const body = lines.slice(i + 1, j).join('\n')
    if (body.trim()) {
      const name = /(?:^|\s)name=(\S+)/.exec(m[2])?.[1]
      const firstLine = body.split('\n').find((l) => l.trim() && !/^\s*--/.test(l))?.trim() ?? ''
      const named = db ? (sqlTitle(body) ?? name) : (bareName(m[2]) ?? sqlTitle(body))
      out.push({ path, line: i + 1, title: named ?? (firstLine.length > 70 ? `${firstLine.slice(0, 67)}…` : firstLine || 'Запрос'), name, db: db?.[1] ?? '', sql: body, from: sqlFromTable(body) })
    }
    i = j
  }
  return out
}
