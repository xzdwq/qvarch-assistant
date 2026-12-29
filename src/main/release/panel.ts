import type { BranchChoice, GitOp, ServerState, WorkingState } from '../../shared/releaseGit'
import type { TaskMatch } from '../../shared/releaseTasks'
import { BranchCommitInfo, BranchDiffStat, BranchRef, ConflictSource, MainStatus, ReleasePlan, ReleaseProgressEvent, StaleBranchHint } from './core/types'

/**
 * The extension's webview panel, for the app: the same host interface and the same messages, but they go to
 * the "Релиз" section of the main window over IPC (see main/index.ts) instead of a VS Code webview.
 */
export interface BranchListInfo {
  totalMatches: number
  totalBranches: number
  truncated: boolean
  limit: number
  refreshedGitState: boolean
  /** More may come: the commit messages are still being searched. */
  partial: boolean
}

export interface ReleasePanelHost {
  onRefreshBranches(): Promise<void>
  /** The working folder's state read anew — the section or the window was shown again. */
  onRefreshCurrentBranch(): Promise<void>
  onFilterBranches(query: string): Promise<void>
  onSetBranchListLimit(limit: number, hideAlreadyInMain: boolean): Promise<void>
  onSetHideServiceBranches(hide: boolean): Promise<void>
  onSwitchBranch(branchName: string): Promise<void>
  onPullCurrentBranch(): Promise<void>
  onExpandBranch(ref: string): Promise<void>
  onCountBranchChanges(): Promise<void>
  onSelectTaskBranches(keys: string[], requestId: number): Promise<void>
  onBuildPlan(selectedRefs: string[]): Promise<void>
  onClearPlan(): Promise<void>
  onToggleItem(sha: string, included: boolean): Promise<void>
  /** `thenBuild` — goes on to the build right after the branch is there. */
  onStartBuilding(releaseDate: string, thenBuild: boolean): Promise<void>
  onCheckReleaseDate(releaseDate: string): Promise<void>
  onStartAuto(): Promise<void>
  onAbortBuild(): Promise<void>
  onPublishRelease(): Promise<void>
  onSetStaleBranchesLookback(n: number): Promise<void>
}

export interface PanelContext {
  projectId?: string
  projectName?: string
}

/** A message to the renderer: `{ command, ...payload }` (the same as the webview got). */
export type ReleaseMessage = { command: string } & Record<string, unknown>
let sink: (msg: ReleaseMessage) => void = () => {}
export function setReleaseSink(fn: (msg: ReleaseMessage) => void): void {
  sink = fn
}

export class ReleasePanel {
  static current: ReleasePanel | undefined
  /** The project the section shows now. */
  currentProjectId: string | undefined

  static createOrShow(host: ReleasePanelHost, context?: PanelContext): ReleasePanel {
    const today = new Date().toLocaleDateString('sv-SE')
    if (ReleasePanel.current) {
      const p = ReleasePanel.current
      const switched = p.currentProjectId !== context?.projectId
      p.host = host
      p.currentProjectId = context?.projectId
      p.post({ command: 'refreshReleaseDate', today })
      p.post({ command: 'projectName', name: context?.projectName ?? null, id: context?.projectId ?? null })
      if (switched) p.post({ command: 'resetForNewContext' })
      return p
    }
    const p = new ReleasePanel(host)
    p.currentProjectId = context?.projectId
    ReleasePanel.current = p
    p.post({ command: 'projectName', name: context?.projectName ?? null, id: context?.projectId ?? null })
    return p
  }

  private constructor(private host: ReleasePanelHost) {}

  isCurrentHost(host: ReleasePanelHost): boolean {
    return this.host === host
  }

  /** A command from the section (the webview's postMessage). */
  async dispatch(message: { command: string } & Record<string, any>): Promise<void> {
    const h = this.host
    try {
      switch (message.command) {
        case 'refreshBranches':
          return await h.onRefreshBranches()
        case 'refreshCurrentBranch':
          return await h.onRefreshCurrentBranch()
        case 'filterBranches':
          return await h.onFilterBranches(message.query)
        case 'setBranchListLimit':
          return await h.onSetBranchListLimit(message.limit, message.hideAlreadyInMain)
        case 'setHideServiceBranches':
          return await h.onSetHideServiceBranches(message.hide)
        case 'switchBranch':
          return await h.onSwitchBranch(message.branch)
        case 'pullCurrentBranch':
          return await h.onPullCurrentBranch()
        case 'expandBranch':
          return await h.onExpandBranch(message.ref)
        case 'countBranchChanges':
          return await h.onCountBranchChanges()
        case 'selectTaskBranches':
          return await h.onSelectTaskBranches(message.keys, message.requestId)
        case 'buildPlan':
          return await h.onBuildPlan(message.selectedRefs)
        case 'clearPlan':
          return await h.onClearPlan()
        case 'toggleItem':
          return await h.onToggleItem(message.sha, message.included)
        case 'startBuilding':
          return await h.onStartBuilding(message.releaseDate, !!message.thenBuild)
        case 'checkReleaseDate':
          return await h.onCheckReleaseDate(message.releaseDate)
        case 'startAuto':
          return await h.onStartAuto()
        case 'abortBuild':
          return await h.onAbortBuild()
        case 'publishRelease':
          return await h.onPublishRelease()
        case 'setStaleBranchesLookback':
          return await h.onSetStaleBranchesLookback(message.value)
      }
    } catch (err: any) {
      // the project was switched while it ran: its failure is not the new project's
      if (this.host === h) this.postError(err?.message ?? String(err))
    }
  }

  private post(msg: ReleaseMessage): void {
    // the plan and the lists are plain data — a structured clone over IPC
    sink(JSON.parse(JSON.stringify(msg)) as ReleaseMessage)
  }

  postCurrentBranch(working: WorkingState, mainBranch: string, devBranch: string, staleBranchesLookbackReleases: number): void {
    this.post({ command: 'currentBranch', working, mainBranch, devBranch, staleBranchesLookbackReleases })
  }
  /** The operation that changes the repository now; null — it is free. */
  postGitOp(op: GitOp | null): void {
    this.post({ command: 'gitOp', op })
  }
  postServerState(state: ServerState): void {
    this.post({ command: 'serverState', state })
  }
  /** Every branch one can switch to (whatever the list shows). */
  postBranchChoices(choices: BranchChoice[]): void {
    this.post({ command: 'branchChoices', choices })
  }
  /** main or a picked branch moved since the chronology was built. */
  postPlanOutdated(outdated: boolean): void {
    this.post({ command: 'planOutdated', outdated })
  }
  postReleaseBranchInfo(
    releaseBranch: string,
    commits: Array<{ sha: string; subject: string; authorDate: string; authorName: string; taskUrl: string | null; prUrl: string | null; commitUrl: string | null }>,
    note: string | null = null,
  ): void {
    this.post({ command: 'releaseBranchInfo', releaseBranch, commits, note })
  }
  postReleaseBranchPatternCount(count: number): void {
    this.post({ command: 'releaseBranchPatternCount', count })
  }
  postReleaseDateCheck(branchName: string, exists: boolean): void {
    this.post({ command: 'releaseDateCheck', branchName, exists })
  }
  postBranches(branches: BranchRef[], selectedRefs: string[], info: BranchListInfo): void {
    this.post({ command: 'branches', branches, selectedRefs, info })
  }
  /** The branches were read anew: refs that are shown under another one now (see joinTwins) — a selection follows. */
  postRenamedRefs(renamed: Record<string, string>): void {
    this.post({ command: 'renamedRefs', renamed })
  }
  /** The shown branches that are fully in main by the quick check (it comes after the list). */
  postQuickInMain(refs: string[]): void {
    this.post({ command: 'quickInMain', refs })
  }
  postBranchCommits(ref: string, commits: BranchCommitInfo[], truncated: boolean, forkedFrom: string | null = null): void {
    this.post({ command: 'branchCommits', ref, commits, truncated, forkedFrom })
  }
  postStaleBranchesLoading(): void {
    this.post({ command: 'staleBranchesLoading' })
  }
  postStaleBranches(hints: StaleBranchHint[]): void {
    this.post({ command: 'staleBranches', hints })
  }
  postBranchMainStatus(statusByRef: Record<string, MainStatus>): void {
    this.post({ command: 'branchMainStatus', statusByRef })
  }
  postBranchDiffStats(diffStatByRef: Record<string, BranchDiffStat>): void {
    this.post({ command: 'branchDiffStats', diffStatByRef })
  }
  /** Whether the "changes" of the shown branches are being counted. */
  postBranchChanges(running: boolean): void {
    this.post({ command: 'branchChanges', running })
  }
  /** The branches of a Jira release's tasks (answers selectTaskBranches with its requestId). */
  postTaskBranches(requestId: number, matches: TaskMatch[]): void {
    this.post({ command: 'taskBranches', requestId, matches })
  }
  postPlan(plan: ReleasePlan | null): void {
    this.post({ command: 'planBuilt', plan })
  }
  postConflictAnalysisUpdate(updates: Array<{ sha: string; conflictSources: ConflictSource[] }>): void {
    this.post({ command: 'conflictAnalysisUpdate', updates })
  }
  postSelectedRefs(refs: string[]): void {
    this.post({ command: 'selectedRefs', refs })
  }
  postPlanBuilding(): void {
    this.post({ command: 'planBuilding' })
  }
  postProgress(event: ReleaseProgressEvent): void {
    this.post({ command: 'progress', event })
  }
  postPublished(): void {
    this.post({ command: 'published' })
  }
  postError(message: string): void {
    this.post({ command: 'error', message })
  }
}
