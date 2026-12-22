/**
 * The lines an AI agent wrote in a personal note (a shared one keeps it in its edits' marks): each by its place — the
 * marks follow the note's edits (a line moved keeps its mark, a line changed or typed anew is the person's), never by
 * the text alone (a person's own line the same as the agent's elsewhere is the person's). A line of nothing but signs
 * (a fence, a rule, a bracket) is nobody's.
 */

/** As kept: `<line>:<the line's hash>` → the agent (an old record: the hash alone). */
export type AgentLines = Record<string, string>
/** A text's agents' lines: 0-based line → the agent. */
export type LineMarks = Map<number, string>

/** A line that can be someone's: it holds a letter or a digit. */
export const markable = (line: string): boolean => /[\p{L}\p{N}]/u.test(line)

/** A line's hash (its text trimmed; FNV-1a). */
export function lineHash(line: string): string {
  let h = 0x811c9dc5
  for (const ch of line.trim()) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0
  return h.toString(36)
}

/** A kept key: the line and its hash. */
export const KEPT_KEY = /^(\d{1,7}):([0-9a-z]{1,8})$/

/**
 * The marks of a text by its kept record: a line holds its mark while its text is the one marked. An old record
 * (hashes only) — a mark goes only to a text met once in the note (which of the same lines was the agent's is unknown).
 */
export function marksOfKept(text: string, kept: AgentLines): LineMarks {
  const lines = text.split('\n')
  const out: LineMarks = new Map()
  let once: Map<string, number> | undefined
  for (const [key, name] of Object.entries(kept)) {
    const m = KEPT_KEY.exec(key)
    if (m) {
      const i = Number(m[1])
      if (i < lines.length && markable(lines[i]) && lineHash(lines[i]) === m[2]) out.set(i, name)
      continue
    }
    once ??= uniqueLines(lines)
    const i = once.get(key)
    if (i !== undefined && !out.has(i)) out.set(i, name)
  }
  return out
}
/** Each markable line's hash met once in the text → its line. */
function uniqueLines(lines: string[]): Map<string, number> {
  const at = new Map<string, number>()
  const twice = new Set<string>()
  lines.forEach((l, i) => {
    if (!markable(l)) return
    const h = lineHash(l)
    if (at.has(h)) twice.add(h)
    else at.set(h, i)
  })
  for (const h of twice) at.delete(h)
  return at
}
/** The marks as kept (the note's lines with their text: a mark is never taken by another text). */
export function keptOfMarks(text: string, marks: LineMarks): AgentLines {
  const lines = text.split('\n')
  const out: AgentLines = {}
  for (const [i, name] of [...marks].sort((a, b) => a[0] - b[0])) if (i < lines.length && markable(lines[i])) out[`${i}:${lineHash(lines[i])}`] = name
  return out
}

/** (lines × lines above it — the changed part matched by its ends only) */
const MATCH_MAX = 4_000_000
/**
 * The lines left as they were by a change (old line → new line): the common start and end, and in between the longest
 * run of equal lines in order. A line changed, put in or taken away has no pair.
 */
export function unchangedLines(before: string, after: string): Map<number, number> {
  const a = before.split('\n')
  const b = after.split('\n')
  const out = new Map<number, number>()
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) out.set(head, head++)
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) {
    out.set(a.length - 1 - tail, b.length - 1 - tail)
    tail++
  }
  const n = a.length - head - tail
  const m = b.length - head - tail
  if (n && m && n * m <= MATCH_MAX) for (const [i, j] of commonRun(a.slice(head, head + n), b.slice(head, head + m))) out.set(head + i, head + j)
  return out
}
/** The longest common run of two line lists (LCS): its pairs of places. */
function commonRun(a: string[], b: string[]): Array<[number, number]> {
  const w = b.length + 1
  const len = new Uint32Array((a.length + 1) * w)
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) len[i * w + j] = a[i] === b[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1])
  const out: Array<[number, number]> = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) out.push([i++, j++])
    else if (len[(i + 1) * w + j] >= len[i * w + j + 1]) i++
    else j++
  }
  return out
}

/** The marks after a person's change: each with its line, where it went (a line changed — its mark gone). */
export function followMarks(before: string, after: string, marks: LineMarks): LineMarks {
  if (!marks.size || before === after) return marks
  const moved = unchangedLines(before, after)
  const out: LineMarks = new Map()
  for (const [i, name] of marks) {
    const j = moved.get(i)
    if (j !== undefined) out.set(j, name)
  }
  return out
}
/** The marks after an agent's change: its lines put in or changed — its; the rest follow their lines. */
export function marksAfterAgent(marks: LineMarks, before: string, after: string, agent: string): LineMarks {
  const moved = unchangedLines(before, after)
  const out: LineMarks = new Map()
  for (const [i, name] of marks) {
    const j = moved.get(i)
    if (j !== undefined) out.set(j, name)
  }
  const kept = new Set(moved.values())
  after.split('\n').forEach((l, j) => {
    if (!kept.has(j) && markable(l)) out.set(j, agent)
  })
  return out
}

/** The first line a change put in (a link to the note points there); none — nothing new but signs. */
export function firstWrittenLine(before: string, after: string): string | undefined {
  const had = new Set(before.split('\n').map((l) => l.trim()))
  return after.split('\n').find((l) => markable(l) && !had.has(l.trim()))
}

/** Which lines of a text are shown as the agents' (0-based line → the agent's name): the marks, one run without gaps. */
export function agentLineMarks(text: string, marks: LineMarks): Map<number, string> {
  const out = new Map<number, string>()
  if (!marks.size) return out
  const lines = text.split('\n')
  lines.forEach((l, i) => {
    const name = markable(l) ? marks.get(i) : undefined
    if (name) out.set(i, name)
  })
  // the lines of nothing but signs (blank, a fence's end) between two of one agent's — its too: one run, no gaps
  let prev: { at: number; name: string } | undefined
  lines.forEach((l, i) => {
    if (!markable(l)) return
    const name = out.get(i)
    if (name && prev?.name === name) for (let j = prev.at + 1; j < i; j++) out.set(j, name)
    prev = name ? { at: i, name } : undefined
  })
  return out
}
