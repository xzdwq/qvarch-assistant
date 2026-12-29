import { reactive, ref } from 'vue'
import type { BranchCommitInfo, BranchDiffStat, BranchRef, MainStatus, ProjectProfile, ReleasePlan, StaleBranchHint } from '@shared/release'
import type { JiraVersion, VersionTask } from '@shared/jira'
import { emptyServerState, emptyWorkingState, type BranchChoice, type GitOp } from '@shared/releaseGit'
import type { TaskMatch } from '@shared/releaseTasks'
import { makeColors } from './releaseRail'
import { todayKey } from './today'

/**
 * The "Релиз" section's state — kept here, outside the component, so that leaving the section and coming
 * back keeps the branch list, the selection and the chronology (the extension's panel was "retained" too).
 * What changes it — the session's messages and the section's commands — is releaseStore.ts.
 */
export const colors = makeColors()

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
  /** The shown branches fully in main by the quick check (comes after the list). */
  quickInMain: new Set<string>(),
  /** What the branch list shows («N из M»); null — the branches are still loading. */
  listInfo: null as string | null,
  /** The list is being filtered (or its commit messages are still searched). */
  searching: false,
  limit: 100,
  limitInit: false,
  filter: '',
  hideInMain: false,
  showService: false,
  /** The Jira release whose tasks' branches were ticked (kept while the section is switched). */
  jiraRelease: undefined as JiraVersion | undefined,
  jiraReleaseInfo: '',
  /** Its tasks and the branches found for them in the open project. */
  jiraTasks: [] as VersionTask[],
  jiraMatches: [] as TaskMatch[],
  /** The session is looking for the release's task branches. */
  jiraBusy: false,
  /** The open branch and what is not committed in the folder. */
  working: emptyWorkingState(),
  /** How fresh the server's data is. */
  server: emptyServerState(),
  /** The operation that changes the repository now; null — it is free. */
  op: null as GitOp | null,
  /** Every branch one can switch to. */
  choices: [] as BranchChoice[],
  /** main or a picked branch moved since the chronology was built. */
  planOutdated: false,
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
/** No reading runs (what changes the repository is `op`). `changes` — the branches' changes are being counted. */
export function idleBusy() {
  return { refresh: false, plan: false, changes: false }
}
/** Bumped on every change of the chronology — the rail is redrawn. */
export const planTick = ref(0)
