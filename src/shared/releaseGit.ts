/**
 * The release section's repository state as the window shows it: the running git operation, how fresh the server's
 * data is, the open branch, the branches to switch to and the checks before the build. Pure — no git, no DOM.
 */

/** Operations that change the repository — one at a time; the text says what is going on. */
export const GIT_OPS = {
  switch: 'Переключаем ветку…',
  pull: 'Получаем изменения…',
  sync: 'Обновляем основные ветки…',
  create: 'Создаём релизную ветку…',
  build: 'Собираем релиз…',
  abort: 'Отменяем сборку…',
  publish: 'Публикуем релизную ветку…',
} as const
export type GitOp = keyof typeof GIT_OPS

/** The working folder: its branch against the server's one and what is not committed. */
export interface WorkingState {
  /** '' — no branch (a detached HEAD). */
  current: string
  upstream: string | null
  ahead: number
  behind: number
  hasStaged: boolean
  hasUnstaged: boolean
  /** Changes of tracked files: they stop a switch, a pull and the build; untracked files do not. */
  hasTracked: boolean
  /** A cherry-pick is started and not finished. */
  cherryPick: boolean
}
export const emptyWorkingState = (): WorkingState => ({ current: '', upstream: null, ahead: 0, behind: 0, hasStaged: false, hasUnstaged: false, hasTracked: false, cherryPick: false })

/** The data from the server: when it came, whether it is coming now, why it did not. */
export interface ServerState {
  /** false — the repository has no such remote: everything is local. */
  hasRemote: boolean
  fetching: boolean
  /** ms; null — never. */
  fetchedAt: number | null
  error: string | null
  /** The ref the release is counted from (origin/main). */
  mainRef: string
  /** Commits of the local main the server does not have — they are not in the release. */
  mainUnpushed: number
}
export const emptyServerState = (): ServerState => ({ hasRemote: true, fetching: false, fetchedAt: null, error: null, mainRef: '', mainUnpushed: 0 })

/** Data younger than this is not asked for again when a project is opened. */
export const FRESH_FETCH_MS = 5 * 60_000
/** Data older than this is worth a warning before the build. */
export const OLD_FETCH_MS = 60 * 60_000

export const isFetchOld = (fetchedAt: number | null, now: number, limit: number): boolean => fetchedAt === null || now - fetchedAt > limit

/** "только что", "5 мин назад", "3 ч назад", "12 дн назад". */
export function agoText(at: number, now: number): string {
  const min = Math.floor(Math.max(0, now - at) / 60_000)
  if (min < 1) return 'только что'
  if (min < 60) return `${min} мин назад`
  const h = Math.floor(min / 60)
  return h < 24 ? `${h} ч назад` : `${Math.floor(h / 24)} дн назад`
}

/** Why the branch cannot be changed now (switch, pull, create); '' — it can. */
export function changeBlockedReason(op: GitOp | null, state: WorkingState): string {
  if (op) return GIT_OPS[op]
  if (state.cherryPick) return 'Не закончен cherry-pick: разрешите конфликт и продолжите сборку или отмените её'
  if (state.hasTracked) return 'Есть незакоммиченные изменения: закоммитьте их, уберите в stash или отмените'
  return ''
}

/** A branch to switch to: one entry for a name, wherever it is. */
export interface BranchChoice {
  name: string
  date: string
  local: boolean
}

/** One entry per name in the given order (newest first); a branch that is only on the server is not `local`. */
export function branchChoices(branches: Array<{ name: string; isRemote: boolean; lastCommitDate: string }>): BranchChoice[] {
  const byName = new Map<string, BranchChoice>()
  for (const b of branches) {
    const known = byName.get(b.name)
    if (!known) byName.set(b.name, { name: b.name, date: b.lastCommitDate, local: !b.isRemote })
    else if (!b.isRemote) known.local = true
  }
  return [...byName.values()]
}

/** Every word of the query is in the name; the pinned names (the project's dev and main) go first, in their order. */
export function filterChoices(choices: BranchChoice[], query: string, pinned: string[]): BranchChoice[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = choices.filter((c) => words.every((w) => c.name.toLowerCase().includes(w)))
  const rank = (c: BranchChoice): number => {
    const i = pinned.indexOf(c.name)
    return i < 0 ? pinned.length : i
  }
  return hit.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c)
}

/** How a check before the build came out. */
export type CheckLevel = 'ok' | 'warn' | 'bad'
export interface ReleaseCheck {
  id: string
  level: CheckLevel
  text: string
}

export interface ReadinessInput {
  now: number
  server: ServerState
  working: WorkingState
  mainBranch: string
  hasPlan: boolean
  /** The chronology is built from the current selection. */
  planInSync: boolean
  /** main or the picked branches moved since the chronology was built. */
  planOutdated: boolean
  conflicts: number
  conditional: number
  /** Tasks of the picked Jira release without a ticked branch; null — no release picked. */
  tasksWithoutBranch: number | null
}

/** The checks before the build, in the order they matter. Only "bad" ones stop the git steps. */
export function releaseChecks(i: ReadinessInput): ReleaseCheck[] {
  const out: ReleaseCheck[] = []
  const add = (id: string, level: CheckLevel, text: string): void => void out.push({ id, level, text })

  const main = i.server.mainRef || i.mainBranch
  if (!i.server.hasRemote) add('server', 'warn', `Сервера у репозитория нет: релиз считается от локальной ${i.mainBranch}`)
  else if (i.server.fetching) add('server', 'warn', 'Данные с сервера ещё загружаются')
  else if (i.server.fetchedAt === null) add('server', 'warn', `Данные с сервера не загружены: ${main} может быть старой`)
  else {
    const old = !!i.server.error || isFetchOld(i.server.fetchedAt, i.now, OLD_FETCH_MS)
    add('server', old ? 'warn' : 'ok', `${main} обновлена ${agoText(i.server.fetchedAt, i.now)}${i.server.error ? ', последняя попытка не удалась' : ''}`)
  }
  if (i.server.mainUnpushed) add('unpushed', 'warn', `В локальной ${i.mainBranch} неотправленных коммитов: ${i.server.mainUnpushed}. В релиз они не войдут`)

  if (!i.hasPlan) add('plan', 'warn', 'Хронология не построена')
  else if (!i.planInSync) add('plan', 'warn', 'Выбор веток изменился: перестройте хронологию')
  else if (i.planOutdated) add('plan', 'warn', 'После построения хронологии появились новые коммиты: перестройте её')
  else add('plan', 'ok', 'Хронология соответствует выбору')

  if (i.hasPlan) {
    if (i.conflicts) add('conflicts', 'warn', `Конфликтов: ${i.conflicts}. Сборка остановится на них`)
    else if (i.conditional) add('conflicts', 'warn', `Возможных конфликтов: ${i.conditional}`)
    else add('conflicts', 'ok', 'Конфликтов нет')
  }
  if (i.tasksWithoutBranch !== null) {
    if (i.tasksWithoutBranch) add('tasks', 'warn', `Задач релиза без выбранной ветки: ${i.tasksWithoutBranch}`)
    else add('tasks', 'ok', 'У всех задач релиза выбраны ветки')
  }

  if (i.working.cherryPick) add('folder', 'warn', 'Не закончен cherry-pick: разрешите конфликт и продолжите сборку')
  else if (i.working.hasTracked) add('folder', 'bad', 'Есть незакоммиченные изменения: закоммитьте их или уберите в stash')
  else add('folder', 'ok', 'Незакоммиченных изменений нет')
  return out
}
