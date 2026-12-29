/**
 * A Jira release's tasks and their branches: by the task's key anywhere in the branch name (whatever the prefix —
 * feature/, fix/, none), or — only as a suggestion — by its bare number after the last "/". Pure.
 */

/** A branch found for a task. */
export interface TaskBranch {
  ref: string
  name: string
  isRemote: boolean
  /** The whole key matched (ticked by itself); false — only the number did (offered). */
  exact: boolean
}
export interface TaskMatch {
  key: string
  branches: TaskBranch[]
}
type NamedBranch = Pick<TaskBranch, 'ref' | 'name' | 'isRemote'>

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The key as a whole word, "-", "_" or nothing between its parts: ABC-12-fix, abc_12, ABC12 — not ABC-123. */
export function taskKeyPattern(key: string): RegExp {
  const cut = key.lastIndexOf('-')
  const body = cut < 0 ? escape(key) : `${escape(key.slice(0, cut))}[-_]?${escape(key.slice(cut + 1))}`
  return new RegExp(`(^|[^A-Za-z0-9])${body}(?![0-9])`, 'i')
}

/** The bare number in the part after the last "/": fix/12, fix/12-text — not XYZ-12, v1.12 or 2024.12. */
export function hasBareTaskNumber(name: string, key: string): boolean {
  const number = key.slice(key.lastIndexOf('-') + 1)
  if (!/^\d+$/.test(number)) return false
  return new RegExp(`(^|[^A-Za-z0-9.-])${number}(?![0-9.])`).test(name.slice(name.lastIndexOf('/') + 1))
}

/**
 * The branches of each task, in the order of the keys. A number is looked for only when no key matched and only
 * among the branches `mayBeTask` allows (a release branch holds dates, not task numbers).
 */
export function matchTaskBranches(branches: NamedBranch[], keys: string[], mayBeTask: (name: string) => boolean = () => true): TaskMatch[] {
  const pick = (b: NamedBranch, exact: boolean): TaskBranch => ({ ref: b.ref, name: b.name, isRemote: b.isRemote, exact })
  return keys.map((key) => {
    const pattern = taskKeyPattern(key)
    const exact = branches.filter((b) => pattern.test(b.name))
    if (exact.length) return { key, branches: exact.map((b) => pick(b, true)) }
    return { key, branches: branches.filter((b) => mayBeTask(b.name) && hasBareTaskNumber(b.name, key)).map((b) => pick(b, false)) }
  })
}

/** What to tick by itself: exact matches; of a local and a server branch of one name — the server's. */
export function branchesToTick(matches: TaskMatch[]): TaskBranch[] {
  const byName = new Map<string, TaskBranch>()
  for (const b of matches.flatMap((m) => m.branches)) {
    if (!b.exact) continue
    const known = byName.get(b.name)
    if (!known || (b.isRemote && !known.isRemote)) byName.set(b.name, b)
  }
  return [...byName.values()]
}

/** The state of a task in the table. */
export type TaskState = 'ready' | 'check' | 'none'
export function taskState(match: TaskMatch, selected: ReadonlySet<string>): TaskState {
  if (match.branches.some((b) => selected.has(b.ref))) return 'ready'
  return match.branches.length ? 'check' : 'none'
}

/** The text by the Jira release picker. */
export function taskTickInfo(matches: TaskMatch[]): string {
  const found = matches.filter((m) => m.branches.some((b) => b.exact)).length
  const maybe = matches.filter((m) => m.branches.length && !m.branches.some((b) => b.exact)).length
  const none = matches.length - found - maybe
  return [`задач ${matches.length}`, `с веткой ${found}`, maybe ? `проверить ${maybe}` : '', none ? `без ветки ${none}` : ''].filter(Boolean).join(' · ')
}
