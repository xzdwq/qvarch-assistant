import { reactive, ref } from 'vue'
import { mainStatusOf, type BranchCommitInfo, type BranchDiffStat, type BranchRef, type ConflictSource, type MainStatus, type ProjectProfile, type ReleasePlan, type ReleaseProgressEvent, type StaleBranchHint } from '@shared/release'
import type { JiraVersion } from '@shared/jira'
import { taskTickInfo, type TaskBranch } from '@shared/releaseView'
import { makeColors } from './releaseRail'
import { onNewDay, todayKey } from './today'

/**
 * The "Релиз" section's state — kept here, outside the component, so that leaving the section and coming
 * back keeps the branch list, the selection and the chronology (the extension's panel was "retained" too).
 * Messages come from main (the session) exactly as they came to the extension's webview.
 */
export const colors = makeColors()

type Msg = { command: string } & Record<string, any>
export const rs = reactive({
  projects: [] as ProjectProfile[],
  projectId: '' as string,
  projectName: '',
  opened: '' as string,
  mainBranch: 'main',
  devBranch: 'dev',
  lookback: 4,
  patternCount: null as number | null,
  branches: [] as BranchRef[],
  selected: new Set<string>(),
  selectionInit: false,
  expanded: new Set<string>(),
  commits: new Map<string, 'loading' | { commits: BranchCommitInfo[]; truncated: boolean; forkedFrom: string | null }>(),
  nameByRef: new Map<string, string>(),
  statusOverride: new Map<string, MainStatus>(),
  diffStats: new Map<string, BranchDiffStat>(),
  /** What the branch list shows («N из M»); null — the branches are still loading. */
  listInfo: null as string | null,
  limit: 100,
  limitInit: false,
  filter: '',
  hideInMain: false,
  showService: false,
  /** The Jira release whose tasks' branches were ticked (kept while the section is switched). */
  jiraRelease: undefined as JiraVersion | undefined,
  jiraReleaseInfo: '',
  /** The session is looking for the release's task branches. */
  jiraBusy: false,
  current: '',
  dirty: { hasStaged: false, hasUnstaged: false },
  dateCheck: { branchName: null as string | null, exists: false },
  releaseDate: todayKey.value,
  plan: null as ReleasePlan | null,
  staleHints: null as StaleBranchHint[] | null,
  staleLoading: false,
  releaseInfo: null as null | { releaseBranch: string; commits: Array<{ sha: string; subject: string; authorDate: string; authorName: string; taskUrl: string | null; commitUrl: string | null }>; note: string | null },
  expandedConflicts: new Set<string>(),
  copied: new Set<string>(),
  contextCollapsed: true,
  published: false,
  error: '',
  /** The last error was a cherry-pick conflict — "Открыть в VS Code" is offered. */
  conflict: false,
  busy: idleBusy(),
})
/** Nothing running: the section's buttons are free. `changes` — the branches' changes are being counted. */
function idleBusy() {
  return { refresh: false, pull: false, plan: false, create: false, start: false, publish: false, changes: false }
}
onNewDay((prev, next) => {
  if (rs.releaseDate === prev) {
    rs.releaseDate = next
    requestDateCheck()
  }
})
/** Bumped on every change of the chronology — the rail is redrawn. */
export const planTick = ref(0)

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
 * The open project's current branch read anew (the section shown again; the first opening reads it by itself). Not
 * while a pull / a branch being made goes: its answer clears their marks — they tell the branch themselves at the end.
 */
export function refreshCurrentBranch(): void {
  if (rs.opened && !rs.busy.pull && !rs.busy.create) send({ command: 'refreshCurrentBranch' })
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
/** Asks the session for the branches of a Jira release's tasks (among all branches, whatever the list limit). */
export function requestTaskBranches(keys: string[]): void {
  rs.jiraBusy = true
  send({ command: 'selectTaskBranches', keys, requestId: ++taskBranchesRequest })
}
/** Forgets the pending tick request (the release was reset or another one is being loaded). */
export function dropTaskBranchesRequest(): void {
  taskBranchesRequest++
  rs.jiraBusy = false
}

/** The task branches came: ticked (names kept for the chips), and the chronology is built right away. */
function onTaskBranches(requestId: number, branches: TaskBranch[], keys: number, found: number): void {
  if (requestId !== taskBranchesRequest) return
  rs.jiraBusy = false
  const selected = new Set(rs.selected)
  for (const b of branches) {
    selected.add(b.ref)
    rs.nameByRef.set(b.ref, b.name)
  }
  rs.selected = selected
  rs.jiraReleaseInfo = taskTickInfo(keys, found)
  if (branches.length) requestPlan()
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
  rs.filter = ''
  rs.hideInMain = false
  rs.showService = false
  rs.expanded = new Set()
  rs.expandedConflicts = new Set()
  rs.commits = new Map()
  rs.nameByRef = new Map()
  rs.statusOverride = new Map()
  rs.diffStats = new Map()
  rs.published = false
  rs.busy.changes = false
  // the other project's session will not answer a tick asked of this one
  dropTaskBranchesRequest()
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
      rs.busy.create = false
      rs.busy.pull = false
      rs.current = msg.current
      rs.dirty = { hasStaged: !!msg.hasStaged, hasUnstaged: !!msg.hasUnstaged }
      rs.mainBranch = msg.mainBranch
      rs.devBranch = msg.devBranch
      rs.lookback = msg.staleBranchesLookbackReleases
      break
    case 'branches': {
      rs.busy.refresh = false
      requestDateCheck()
      if (msg.info.refreshedGitState) {
        rs.statusOverride = new Map()
        rs.diffStats = new Map()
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
      onTaskBranches(msg.requestId, msg.branches, msg.keys, msg.found)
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
          rs.busy.start = false
          showError(`Конфликт на коммите ${ev.item.sha.slice(0, 8)} «${ev.item.subject}». Разрешите его в репозитории и нажмите «Продолжить сборку».`, true)
          break
        case 'done':
          rs.busy.start = false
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
      rs.busy.publish = false
      rs.published = true
      break
    case 'error':
      rs.busy = idleBusy()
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
