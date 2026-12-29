import { mainStatusOf, type BranchCommitInfo, type BranchDiffStat, type BranchRef, type ConflictSource, type MainStatus, type ReleaseProgressEvent, type StaleBranchHint } from '@shared/release'
import { emptyServerState, emptyWorkingState } from '@shared/releaseGit'
import { branchesToTick, taskTickInfo, type TaskMatch } from '@shared/releaseTasks'
import { colors, idleBusy, planTick, rs } from './releaseState'
import { onNewDay } from './today'

/**
 * The "Релиз" section's commands to the session in main and its messages back, over the state of releaseState.ts.
 */
export { colors, planTick, rs }

type Msg = { command: string } & Record<string, any>

onNewDay((prev, next) => {
  if (rs.releaseDate === prev) {
    rs.releaseDate = next
    requestDateCheck()
  }
})

const KEY = 'qa.release.project'
try {
  rs.projectId = localStorage.getItem(KEY) ?? ''
} catch {
  // first run
}

export function send(msg: Msg): void {
  void window.qa.releaseCmd(msg)
}
/**
 * The open project's folder read anew (the section or the window shown again: it may have been changed in a terminal;
 * the first opening reads it by itself). A running operation tells it at its end.
 */
export function refreshCurrentBranch(): void {
  if (rs.opened && !rs.op) send({ command: 'refreshCurrentBranch' })
}
export function showError(m: string, conflict = false): void {
  rs.error = m
  rs.conflict = conflict && !!m
}

export async function loadProjects(): Promise<void> {
  rs.projects = await window.qa.releaseProjects()
}

/** Opens a project in the section (a new session in main); `force` — again even if it is open already. */
export async function openProject(id: string, force = false, resume = false): Promise<void> {
  if (!id) return
  if (rs.opened === id && !force) return
  rs.projectId = id
  rs.opened = id
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // not remembered — fine
  }
  rs.listInfo = null
  // the new session starts without filters — even of the same project
  resetFilters()
  try {
    await window.qa.releaseOpen(id, resume)
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e))
  }
}

/** Builds the chronology of the selected branches (with the conflict check). */
export function requestPlan(): void {
  showError('')
  rs.busy.plan = true
  send({ command: 'buildPlan', selectedRefs: [...rs.selected] })
}

/** The id of the last Jira tick request — a later pick or a reset makes an older answer stale. */
let taskBranchesRequest = 0
/**
 * What to do with the branches found: `build` — tick them and build the chronology (the release was just picked),
 * `add` — tick only those not offered before (the server brought new ones), `show` — only show (another project).
 */
type TaskTicking = 'build' | 'add' | 'show'
let taskTicking: TaskTicking = 'show'
/** The names ticked by the release already: one the person took out is not ticked again. */
let offeredNames = new Set<string>()
/** Asks the session for the branches of the Jira release's tasks (among all branches, whatever the list limit). */
export function requestTaskBranches(ticking: TaskTicking): void {
  taskTicking = ticking
  if (ticking === 'build') offeredNames = new Set()
  rs.jiraBusy = true
  send({ command: 'selectTaskBranches', keys: rs.jiraTasks.map((t) => t.key), requestId: ++taskBranchesRequest })
}
/** Forgets the pending tick request (the release was reset or another one is being loaded). */
export function dropTaskBranchesRequest(): void {
  taskBranchesRequest++
  rs.jiraBusy = false
}

/** The task branches came: shown by task (names kept for the chips), the new ones ticked as asked. */
function onTaskBranches(requestId: number, matches: TaskMatch[]): void {
  if (requestId !== taskBranchesRequest) return
  rs.jiraBusy = false
  rs.jiraMatches = matches
  rs.jiraReleaseInfo = taskTickInfo(matches)
  for (const b of matches.flatMap((m) => m.branches)) rs.nameByRef.set(b.ref, b.name)
  if (taskTicking === 'show') return
  const fresh = branchesToTick(matches).filter((b) => !offeredNames.has(b.name))
  for (const b of fresh) offeredNames.add(b.name)
  if (!fresh.length) return
  rs.selected = new Set([...rs.selected, ...fresh.map((b) => b.ref)])
  if (taskTicking === 'build') requestPlan()
}

/** Refs that are shown under another one now (a branch joined with its server twin): what was picked follows. */
function followRenamed(renamed: Record<string, string>): void {
  for (const [from, to] of Object.entries(renamed)) {
    const name = rs.nameByRef.get(from)
    if (name) rs.nameByRef.set(to, name)
  }
  if ([...rs.selected].some((r) => renamed[r])) rs.selected = new Set([...rs.selected].map((r) => renamed[r] ?? r))
}

function resetFilters(): void {
  rs.filter = ''
  rs.hideInMain = false
  rs.showService = false
}

export function requestDateCheck(): void {
  send({ command: 'checkReleaseDate', releaseDate: rs.releaseDate.trim() })
}

function resetForNewContext(): void {
  rs.branches = []
  rs.selected = new Set()
  rs.selectionInit = false
  rs.limitInit = false
  rs.plan = null
  rs.releaseInfo = null
  rs.patternCount = null
  rs.dateCheck = { branchName: null, exists: false }
  showError('')
  rs.listInfo = null
  rs.staleHints = null
  rs.staleLoading = false
  rs.copied = new Set()
  rs.expanded = new Set()
  rs.expandedConflicts = new Set()
  rs.commits = new Map()
  rs.nameByRef = new Map()
  rs.statusOverride = new Map()
  rs.diffStats = new Map()
  rs.published = false
  rs.busy = idleBusy()
  rs.searching = false
  rs.quickInMain = new Set()
  rs.working = emptyWorkingState()
  rs.server = emptyServerState()
  rs.op = null
  rs.choices = []
  rs.planOutdated = false
  // the other project's session will not answer a tick asked of this one; the release stays, its branches are looked
  // for here — but ticked only when asked: this project may have a build of its own open
  dropTaskBranchesRequest()
  taskTicking = 'show'
  offeredNames = new Set()
  rs.jiraMatches = []
  rs.jiraReleaseInfo = ''
  colors.reset()
  planTick.value++
}

function onMsg(msg: Msg): void {
  switch (msg.command) {
    case 'refreshReleaseDate':
      rs.releaseDate = msg.today
      requestDateCheck()
      break
    case 'projectName':
      rs.projectName = msg.name ?? ''
      break
    case 'resetForNewContext':
      resetForNewContext()
      break
    case 'currentBranch':
      rs.working = msg.working
      rs.mainBranch = msg.mainBranch
      rs.devBranch = msg.devBranch
      rs.lookback = msg.staleBranchesLookbackReleases
      break
    case 'gitOp':
      rs.op = msg.op
      break
    case 'serverState':
      rs.server = msg.state
      break
    case 'branchChoices':
      rs.choices = msg.choices
      break
    case 'planOutdated':
      rs.planOutdated = !!msg.outdated
      break
    case 'renamedRefs':
      followRenamed(msg.renamed)
      break
    case 'quickInMain':
      rs.quickInMain = new Set(msg.refs)
      break
    case 'workerGone':
      rs.op = null
      rs.server.fetching = false
      break
    case 'branches': {
      rs.busy.refresh = false
      rs.searching = !!msg.info.partial
      requestDateCheck()
      if (msg.info.refreshedGitState) {
        rs.statusOverride = new Map()
        rs.diffStats = new Map()
        if (rs.jiraTasks.length) requestTaskBranches(taskTicking === 'show' ? 'show' : 'add')
      }
      rs.branches = msg.branches
      for (const b of msg.branches as BranchRef[]) rs.nameByRef.set(b.ref, b.name)
      if (!rs.selectionInit) {
        rs.selected = new Set(msg.selectedRefs)
        rs.selectionInit = true
      }
      if (!rs.limitInit) {
        rs.limit = msg.info.limit
        rs.limitInit = true
      }
      const info = msg.info
      // the whole line under the list (null — still loading)
      rs.listInfo =
        info.totalBranches === 0
          ? 'В репозитории нет веток.'
          : info.truncated
            ? `Показано ${msg.branches.length} из ${info.totalMatches} (всего ${info.totalBranches}).`
            : `Показано ${msg.branches.length} из ${info.totalBranches}.`
      break
    }
    case 'branchMainStatus':
      for (const [ref, s] of Object.entries(msg.statusByRef as Record<string, MainStatus>)) rs.statusOverride.set(ref, s)
      // the precise status came later than the slice: hide the ones that turned out to be in main
      if (rs.hideInMain) {
        const full = new Set(Object.entries(msg.statusByRef as Record<string, MainStatus>).filter(([, s]) => s === 'full').map(([r]) => r))
        if (full.size) rs.branches = rs.branches.filter((b) => !full.has(b.ref))
      }
      break
    case 'branchChanges':
      rs.busy.changes = !!msg.running
      break
    case 'taskBranches':
      onTaskBranches(msg.requestId, msg.matches)
      break
    case 'branchDiffStats':
      for (const [ref, s] of Object.entries(msg.diffStatByRef as Record<string, BranchDiffStat>)) rs.diffStats.set(ref, s)
      break
    case 'branchCommits': {
      rs.commits.set(msg.ref, { commits: msg.commits, truncated: msg.truncated, forkedFrom: msg.forkedFrom })
      const list = msg.commits as BranchCommitInfo[]
      if (list.length) {
        rs.statusOverride.set(msg.ref, mainStatusOf(list.filter((c) => c.alreadyInMain).length, list.length))
      }
      break
    }
    case 'selectedRefs':
      rs.selected = new Set(msg.refs)
      rs.selectionInit = true
      break
    case 'planBuilding':
      rs.busy.plan = true
      break
    case 'planBuilt':
      rs.busy.plan = false
      rs.plan = msg.plan
      rs.staleHints = null
      rs.releaseInfo = null
      rs.copied = new Set()
      rs.published = false
      rs.planOutdated = false
      planTick.value++
      break
    case 'conflictAnalysisUpdate':
      if (rs.plan) {
        const by = new Map((msg.updates as Array<{ sha: string; conflictSources: ConflictSource[] }>).map((u) => [u.sha, u.conflictSources]))
        for (const it of rs.plan.items) {
          const s = by.get(it.sha)
          if (s) it.dryRunConflictSources = s
        }
        planTick.value++
      }
      break
    case 'releaseBranchPatternCount':
      rs.patternCount = msg.count
      break
    case 'releaseDateCheck':
      rs.dateCheck = { branchName: msg.branchName, exists: msg.exists }
      break
    case 'releaseBranchInfo':
      rs.releaseInfo = { releaseBranch: msg.releaseBranch, commits: msg.commits ?? [], note: msg.note ?? null }
      break
    case 'staleBranchesLoading':
      rs.staleLoading = true
      break
    case 'staleBranches':
      rs.staleLoading = false
      rs.staleHints = msg.hints
      for (const h of msg.hints as StaleBranchHint[]) rs.nameByRef.set(h.ref, h.branch)
      break
    case 'progress': {
      if (!rs.plan) return
      const ev = msg.event as ReleaseProgressEvent
      switch (ev.type) {
        case 'applied': {
          const f = rs.plan.items.find((i) => i.sha === ev.item.sha)
          if (f) f.applied = true
          planTick.value++
          break
        }
        case 'conflict':
          showError(`Конфликт на коммите ${ev.item.sha.slice(0, 8)} «${ev.item.subject}». Разрешите его в репозитории и нажмите «Продолжить сборку».`, true)
          break
        case 'done':
          showError('')
          break
        default: {
          // an event of a newer main — ignored
          const unknown: never = ev
          void unknown
        }
      }
      break
    }
    case 'published':
      rs.published = true
      break
    case 'error':
      rs.busy = idleBusy()
      rs.searching = false
      rs.jiraBusy = false
      showError(msg.message)
      break
  }
}
let listening = false
export function listen(): void {
  if (listening) return
  listening = true
  window.qa.onRelease(onMsg)
}
