import { branchChoices } from '../../../shared/releaseGit';
import { matchTaskBranches, type TaskMatch } from '../../../shared/releaseTasks';
import { clampBranchListLimit } from '../../../shared/releaseView';
import { mapWithConcurrency } from '../core/concurrency';
import { boundedPatchIdSince, earliestDate } from '../core/isoDates';
import { CONCURRENCY, FAST_PATCH_ID_WINDOW_DAYS } from '../core/planLimits';
import { BranchRef } from '../core/types';
import { mainSubjectDateKey, type MergeEventDetails } from '../git/gitService';
import { branchMatchesNeedles, differingTwins, joinTwins, parseFilterNeedles } from './branchRules';
import { lastCommitPrNumber } from './planShapes';
import type { SessionState } from './sessionState';

/** The slice the section shows now and its generation — the "changes" pass works over it. */
export interface ShownSlice {
  branches: BranchRef[];
  generation: number;
}

/** What every slice of one request shares. */
interface SliceContext {
  generation: number;
  mainRef: string;
  mergeEvents: Map<string, MergeEventDetails[]>;
  refreshedGitState: boolean;
  partial: boolean;
}

/**
 * The branch list of the section: reads the branches and sends a filtered, limited slice at once; the quick "in main"
 * status follows it. The exact status and the line totals of the rows are counted only on request (BranchChanges).
 */
export class BranchList {
  /** The last filter text — to resend the slice after the limit or a switch changed. */
  private lastFilterQuery = '';
  /**
   * "Hide branches already in main" — applied with the limit by "Apply", not on the click: it filters on the
   * server BEFORE the limit cut (otherwise "show 200" would show fewer), and that needs the status of all matches.
   */
  private hideAlreadyInMain = false;
  /** "Show service branches" off (hidden) by default — a name prefix check, applied at once. */
  private hideServiceBranches = true;
  /** Grows with every slice — a stale result never overwrites a newer list. */
  private sliceGeneration = 0;
  private shownSlice: ShownSlice = { branches: [], generation: 0 };

  /** The refs and their commits as last read — tells whether a fetch brought anything. */
  private readRefs = '';
  /** The quick "in main" answers by a branch's last commit, true for one commit of main. */
  private inMain = { mainSha: '', bySha: new Map<string, boolean>() };

  constructor(private readonly s: SessionState) {}

  /** Re-reads the branches from git and sends the slice (the repository may have changed — refs too). */
  async refresh(): Promise<void> {
    this.s.refs.invalidate();
    // needed by the slice: read alongside the branches, not after them
    this.s.refs.current().catch(() => undefined);
    await this.read();
    await this.sendSlice(this.lastFilterQuery, true);
  }

  /** The same, but the slice goes only when a branch moved, came or went; false — nothing new. */
  async refreshIfChanged(): Promise<boolean> {
    const before = this.readRefs;
    await this.read();
    if (this.readRefs === before) return false;
    this.s.refs.invalidate();
    await this.sendSlice(this.lastFilterQuery, true);
    return true;
  }

  /** Reads every branch; a ref joined with its twin is renamed in the selection too. */
  private async read(): Promise<void> {
    const { git, config, selectedRefs } = this.s;
    const branches = await git.listBranches();
    this.readRefs = branches.map((b) => `${b.ref} ${b.lastCommitSha}`).join('\n');
    const joined = config.hideDuplicateRemoteBranches ? joinTwins(branches, config.remoteName, await this.twinsApart(branches)) : { branches, renamed: {} };
    this.s.fullBranches = joined.branches;
    if ([...selectedRefs].some((r) => joined.renamed[r])) this.s.selectedRefs = new Set([...selectedRefs].map((r) => joined.renamed[r] ?? r));
    this.s.markBranchesRead();
    if (!this.s.isActive()) return;
    this.postReleaseBranchPatternCount();
    this.s.panel.postRenamedRefs(joined.renamed);
    this.s.panel.postBranchChoices(branchChoices(branches));
  }

  /** How far each local branch went from its server twin — only for those that differ (a handful). */
  private async twinsApart(branches: BranchRef[]): Promise<Map<string, { ahead: number; behind: number }>> {
    const apart = new Map<string, { ahead: number; behind: number }>();
    await mapWithConcurrency(differingTwins(branches, this.s.config.remoteName), CONCURRENCY, async ({ local, remote }) => {
      try {
        apart.set(local.name, await this.s.git.aheadBehind(`refs/heads/${local.name}`, `refs/remotes/${remote.ref}`));
      } catch {
        // not known — both stay in the list
      }
    });
    return apart;
  }

  /** The list filter changed. */
  filter(query: string): Promise<void> {
    return this.sendSlice(query);
  }

  /** The limit and "hide already in main" — applied together; the limit is saved to the project. */
  async setLimit(limit: number, hideAlreadyInMain: boolean, saveToProject: (limit: number) => Promise<void>): Promise<void> {
    const normalized = clampBranchListLimit(limit, this.s.config.branchListLimit);
    this.s.config.branchListLimit = normalized;
    this.hideAlreadyInMain = hideAlreadyInMain;
    await saveToProject(normalized);
    await this.sendSlice(this.lastFilterQuery);
  }

  /** Shows / hides the service branches at once. */
  async setHideServiceBranches(hide: boolean): Promise<void> {
    this.hideServiceBranches = hide;
    await this.sendSlice(this.lastFilterQuery);
  }

  /** The shown slice (for the "changes" pass) and whether a generation is still the shown one. */
  shown(): ShownSlice {
    return this.shownSlice;
  }
  isShown(generation: number): boolean {
    return generation === this.sliceGeneration;
  }

  /**
   * The branches of a Jira release's tasks among ALL branches (not only the shown slice — the limit must not
   * hide them), service branches left out as in the list. Waits for the first read of the branches.
   */
  async taskBranches(keys: string[]): Promise<TaskMatch[]> {
    await this.s.branchesRead;
    const pool = this.hideServiceBranches ? this.s.fullBranches.filter((b) => !this.s.rules.isService(b.name)) : this.s.fullBranches;
    return matchTaskBranches(pool, keys, (name) => !this.s.rules.isIgnorableCandidate(name));
  }

  /** How many branches fit the release branch pattern — "how many releases were there", shown on top. */
  private postReleaseBranchPatternCount(): void {
    if (!this.s.isActive()) return;
    this.s.panel.postReleaseBranchPatternCount(this.s.rules.releaseBranches(this.s.fullBranches).length);
  }

  /**
   * The quick "fully in main" status by each branch's LAST commit — subject + author date over the whole
   * history (cheap, no diffs), patch-id (cherry-picked with another context) only within a recent window.
   */
  private async computeFastMainStatus(branches: BranchRef[], mainRef: string): Promise<Map<string, boolean>> {
    const mainSha = await this.s.git.resolveRef(mainRef);
    if (this.inMain.mainSha !== mainSha) this.inMain = { mainSha, bySha: new Map() };
    const { bySha } = this.inMain;
    const unknown = branches.filter((b) => b.lastCommitSha && !bySha.has(b.lastCommitSha));
    for (const [sha, matched] of await this.compareWithMain(unknown, mainRef)) bySha.set(sha, matched);
    return new Map(branches.map((b) => [b.ref, bySha.get(b.lastCommitSha) ?? false] as const));
  }

  /** Last commit → is it in main by content; the costly part of computeFastMainStatus. */
  private async compareWithMain(withSha: BranchRef[], mainRef: string): Promise<Map<string, boolean>> {
    if (withSha.length === 0) return new Map();
    const minDate = earliestDate(withSha, (b) => b.lastCommitDate);
    const [mainIndex, subjectDateIndex, ownPatchIds] = await Promise.all([
      this.s.git.computePatchIdIndex(mainRef, boundedPatchIdSince(minDate, FAST_PATCH_ID_WINDOW_DAYS, new Date())),
      this.s.git.buildMainSubjectDateIndex(mainRef, minDate),
      this.s.git.computePatchIdsForCommits(withSha.map((b) => b.lastCommitSha)),
    ]);
    return new Map(
      withSha.map((b) => {
        const patchId = ownPatchIds.get(b.lastCommitSha);
        const matched = (!!patchId && mainIndex.has(patchId)) || subjectDateIndex.has(mainSubjectDateKey(b.lastCommitSubject, b.lastCommitDate));
        return [b.lastCommitSha, matched] as const;
      })
    );
  }

  /**
   * Branches found not by name but by a not-yet-released commit message: the task key only there — one git call
   * for all. A failed search finds nothing: the branches found by name are shown already.
   */
  private async commitMatches(needles: string[], mainRef: string, known: BranchRef[]): Promise<BranchRef[]> {
    const refs = await this.s.git.searchCommitMessages(needles, mainRef).catch(() => new Set<string>());
    const already = new Set(known.map((b) => b.ref));
    return this.s.fullBranches.filter((b) => refs.has(b.ref) && !already.has(b.ref));
  }

  /**
   * Sends the filtered and limited slice: first what matches by name, then with the branches found by their commit
   * messages. Every await may be overtaken by a newer slice — or the project.
   */
  async sendSlice(filterText: string, refreshedGitState = false): Promise<void> {
    this.lastFilterQuery = filterText;
    const generation = ++this.sliceGeneration;
    const needles = parseFilterNeedles(filterText);

    const { mainRef, mergeEvents } = await this.s.refs.current();
    if (generation !== this.sliceGeneration) return;
    const byName = needles.length ? this.s.fullBranches.filter((b) => branchMatchesNeedles(b, needles)) : this.s.fullBranches;
    const searching = needles.length ? this.commitMatches(needles, mainRef, byName) : null;
    await this.postSlice(byName, { generation, mainRef, mergeEvents, refreshedGitState, partial: !!searching });
    if (!searching) return;
    const extra = await searching;
    if (generation !== this.sliceGeneration) return;
    await this.postSlice([...byName, ...extra], { generation, mainRef, mergeEvents, refreshedGitState: false, partial: false });
  }

  /**
   * Posts one slice, then its quick "in main" status — the list does not wait for it. With "hide already in main" the
   * status is needed for ALL matches before the cut, so that the slice still has `limit` rows.
   */
  private async postSlice(found: BranchRef[], at: SliceContext): Promise<void> {
    const { generation, mainRef, mergeEvents, refreshedGitState, partial } = at;
    const matches = this.hideServiceBranches ? found.filter((b) => !this.s.rules.isService(b.name)) : found;
    const isStale = () => generation !== this.sliceGeneration || !this.s.isActive();

    let candidates = matches;
    let fastStatusByRef = new Map<string, boolean>();
    if (this.hideAlreadyInMain) {
      fastStatusByRef = await this.computeFastMainStatus(matches, mainRef);
      candidates = matches.filter((b) => !fastStatusByRef.get(b.ref));
    }
    const limit = clampBranchListLimit(this.s.config.branchListLimit, this.s.config.branchListLimit);
    const slice = candidates.slice(0, limit);

    // an older request finishing later must never overwrite the newer list ("search adds extra rows")
    if (isStale()) return;

    const sliceWithFlags = slice.map((b) => {
      const prNumber = lastCommitPrNumber(b, mergeEvents);
      // 'full' follows in postQuickInMain (by the last commit), 'partial' — from the "changes" pass or an expanded row
      return { ...b, mainStatus: 'none' as const, prNumber, ...this.s.links.of(b.name, b.lastCommitSubject, b.lastCommitSha, prNumber) };
    });
    this.shownSlice = { branches: slice, generation };
    this.s.panel.postBranches(sliceWithFlags, [...this.s.selectedRefs], {
      totalMatches: candidates.length,
      totalBranches: this.s.fullBranches.length,
      truncated: candidates.length > slice.length,
      limit,
      refreshedGitState,
      partial,
    });
    if (this.hideAlreadyInMain) return;
    fastStatusByRef = await this.computeFastMainStatus(slice, mainRef);
    if (!isStale()) this.s.panel.postQuickInMain(slice.filter((b) => fastStatusByRef.get(b.ref)).map((b) => b.ref));
  }
}
