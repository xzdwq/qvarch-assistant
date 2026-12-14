import { clampBranchListLimit, findTaskBranches, type TaskBranch } from '../../../shared/releaseView';
import { boundedPatchIdSince, earliestDate } from '../core/isoDates';
import { FAST_PATCH_ID_WINDOW_DAYS } from '../core/planLimits';
import { BranchRef } from '../core/types';
import { mainSubjectDateKey } from '../git/gitService';
import { branchMatchesNeedles, dropDuplicateRemoteBranches, parseFilterNeedles } from './branchRules';
import { lastCommitPrNumber } from './planShapes';
import type { SessionState } from './sessionState';

/** The slice the section shows now and its generation — the "changes" pass works over it. */
export interface ShownSlice {
  branches: BranchRef[];
  generation: number;
}

/**
 * The branch list of the section: reads the branches, sends a filtered, limited slice with a quick "in main"
 * status. The exact status and the line totals of the rows are counted only on request (BranchChanges).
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

  constructor(private readonly s: SessionState) {}

  /** Re-reads the branches from git and sends the first slice (the repository may have changed — refs too). */
  async refresh(): Promise<void> {
    this.s.refs.invalidate();
    const branches = await this.s.git.listBranches();
    this.s.fullBranches = this.s.config.hideDuplicateRemoteBranches ? dropDuplicateRemoteBranches(branches) : branches;
    this.s.markBranchesRead();
    this.postReleaseBranchPatternCount();
    await this.sendSlice('', true);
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
  async taskBranches(keys: string[]): Promise<{ branches: TaskBranch[]; found: number }> {
    await this.s.branchesRead;
    const pool = this.hideServiceBranches ? this.s.fullBranches.filter((b) => !this.s.rules.isService(b.name)) : this.s.fullBranches;
    return findTaskBranches(pool, keys);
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
    const withSha = branches.filter((b) => b.lastCommitSha);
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
        return [b.ref, matched] as const;
      })
    );
  }

  /** Branches matching the filter by name, plus those with a matching not-yet-released commit message. */
  private async filterBranches(needles: string[], mainRef: string, generation: number): Promise<BranchRef[] | null> {
    const all = this.s.fullBranches;
    if (!needles.length) return all;
    const nameMatches = all.filter((b) => branchMatchesNeedles(b, needles));
    // e.g. a branch named without the task key, the key only in its commit message — one git call for all
    const commitMatchedRefs = await this.s.git.searchCommitMessages(needles, mainRef);
    if (generation !== this.sliceGeneration) return null;
    if (commitMatchedRefs.size === 0) return nameMatches;
    const alreadyMatched = new Set(nameMatches.map((b) => b.ref));
    const extra = all.filter((b) => commitMatchedRefs.has(b.ref) && !alreadyMatched.has(b.ref));
    return extra.length > 0 ? [...nameMatches, ...extra] : nameMatches;
  }

  /**
   * Sends the filtered and limited slice with the quick status. With "hide already in main" the status is
   * needed for ALL matches before the cut, so the slice still has `limit` rows; otherwise only for the slice.
   * Every await may be overtaken by a newer slice — or the project.
   */
  async sendSlice(filterText: string, refreshedGitState = false): Promise<void> {
    this.lastFilterQuery = filterText;
    const generation = ++this.sliceGeneration;
    const needles = parseFilterNeedles(filterText);

    const { mainRef, mergeEvents } = await this.s.refs.current();
    if (generation !== this.sliceGeneration) return;
    const byFilter = await this.filterBranches(needles, mainRef, generation);
    if (!byFilter) return;
    const matches = this.hideServiceBranches ? byFilter.filter((b) => !this.s.rules.isService(b.name)) : byFilter;

    let candidates = matches;
    let fastStatusByRef = new Map<string, boolean>();
    if (this.hideAlreadyInMain) {
      fastStatusByRef = await this.computeFastMainStatus(matches, mainRef);
      candidates = matches.filter((b) => !fastStatusByRef.get(b.ref));
    }
    const limit = clampBranchListLimit(this.s.config.branchListLimit, this.s.config.branchListLimit);
    const slice = candidates.slice(0, limit);
    if (!this.hideAlreadyInMain) fastStatusByRef = await this.computeFastMainStatus(slice, mainRef);

    // an older request finishing later must never overwrite the newer list ("search adds extra rows")
    if (generation !== this.sliceGeneration || !this.s.isActive()) return;

    const sliceWithFlags = slice.map((b) => {
      const prNumber = lastCommitPrNumber(b, mergeEvents);
      // only none / full here (by the last commit); 'partial' comes from the "changes" pass or an expanded row
      const mainStatus: 'none' | 'full' = fastStatusByRef.get(b.ref) ? 'full' : 'none';
      return { ...b, mainStatus, prNumber, ...this.s.links.of(b.name, b.lastCommitSubject, b.lastCommitSha, prNumber) };
    });
    this.shownSlice = { branches: slice, generation };
    this.s.panel.postBranches(sliceWithFlags, [...this.s.selectedRefs], {
      totalMatches: candidates.length,
      totalBranches: this.s.fullBranches.length,
      truncated: candidates.length > slice.length,
      limit,
      refreshedGitState,
    });
  }
}
