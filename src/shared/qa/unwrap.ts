import { callsOf, type QaCheckKind } from './catalog'

// ---------- taking a check out ----------
/**
 * Takes a check's line (and what belongs to it) out of `lines` at `i`, writing what stays into `out`; returns the
 * last line it took. `pad` — the check line's indent.
 */
type Unwrap = (lines: string[], i: number, pad: string, out: string[]) => number
/** A wrapped body's line a level out. */
const outdent = (l: string, pad: string) => (l.startsWith(`${pad}  `) ? pad + l.slice(pad.length + 2) : l)
/** The line that closes a wrapper opened at `pad` («})»), from `from` on. */
const closingAt = (lines: string[], from: number, pad: string) => {
  let k = from
  // (its closing line — the matrix's may say its mode: «}, { mode: 'query' })»)
  while (k < lines.length && !new RegExp(`^${pad}\\}(?:, \\{ mode: '\\w+' \\})?\\)`).test(lines[k])) k++
  return k
}
/** The checks taken out their own way; any other — a wrapper's body back, or a line of its own gone. */
const UNWRAPS: Partial<Record<QaCheckKind, Unwrap>> = {
  // await qa.doubleSubmit(<locator>) — the click back
  double: (lines, i, _pad, out) => {
    const d = /^(\s*)await\s+qa\.doubleSubmit\((.+)\)\s*(\/\/.*)?$/.exec(lines[i])
    if (d) out.push(`${d[1]}await ${d[2]}.click()`)
    return i
  },
  // the file recorded back into its line; the body a level out
  files: (lines, i, pad, out) => {
    const rec = /recorded: ('(?:\\.|[^'])*')/.exec(lines[i])?.[1]
    const k = closingAt(lines, i + 1, pad)
    for (const l of lines.slice(i + 1, k)) out.push(outdent(rec ? l.replace(/(\.setInputFiles\(|qa\.dropFiles\(.+?, )file\)/, `$1qa.file(${rec}))`) : l, pad))
    return k
  },
  // the fields' recorded values back into their lines; the body a level out
  matrix: (lines, i, pad, out) => {
    const vals: Record<string, string> = {}
    let j = i + 1
    for (; j < lines.length && !/^\s*\}, async \(v\) => \{\s*$/.test(lines[j]); j++) {
      const f = /^\s*(f\d+): \{ name: '(?:\\.|[^'])*', value: (('|"|`)(?:\\.|(?!\3).)*\3), field:/.exec(lines[j])
      if (f) vals[f[1]] = f[2]
    }
    const k = closingAt(lines, j + 1, pad)
    for (const l of lines.slice(j + 1, k)) out.push(outdent(l.replace(/\.fill\(v\.(f\d+)\)/, (all, id: string) => (vals[id] ? `.fill(${vals[id]})` : all)), pad))
    return k
  },
  // its JSON lines, to its closing «)»
  fuzz: (lines, i) => {
    let j = i + 1
    while (j < lines.length && !/^\s*\)\s*(\/\/.*)?$/.test(lines[j])) j++
    return j
  },
  // its hint line under it goes too
  context: (lines, i) => (/^\s*\/\/ ↓ запишите здесь смену/.test(lines[i + 1] ?? '') ? i + 1 : i),
}
const unwrapPlain: Unwrap = (lines, i, pad, out) => {
  // a line of its own — gone
  if (!/=>\s*\{\s*$/.test(lines[i])) return i
  // a wrapper: its body back, a level out, till its closing line
  let j = i + 1
  while (j < lines.length && !new RegExp(`^${pad}\\}`).test(lines[j])) j++
  for (const l of lines.slice(i + 1, j)) out.push(outdent(l, pad))
  return j
}

/** The code without a check (all its lines): a wrapping one — its actions back as they were recorded. */
export function unwrapCheck(code: string, kind: QaCheckKind): string {
  const lines = code.split('\n')
  const call = new RegExp(`^(\\s*)await\\s+qa\\.(?:${callsOf(kind).join('|')})\\(`)
  const unwrap = UNWRAPS[kind] ?? unwrapPlain
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = call.exec(lines[i])
    if (m) i = unwrap(lines, i, m[1], out)
    else out.push(lines[i])
  }
  // «до смены» gone — its comparison means nothing
  return kind === 'context' ? unwrapCheck(out.join('\n'), 'compare') : out.join('\n')
}
