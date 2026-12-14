import { computeMainStatusForBranches } from '../core/planner';
import { BRANCH_CHANGES_CHUNK } from '../core/planLimits';
import type { BranchList, ShownSlice } from './branchList';
import type { SessionState } from './sessionState';

/**
 * The "changes" of the shown branches — each row's line totals and its exact "in main" status (partial too).
 * Up to a few git calls per branch, so only on request; counted in portions, each shown at once, and dropped
 * as soon as the list shows another slice (a filter, the limit, a refresh).
 */
export class BranchChanges {
  private running = false;
  private requested = false;

  constructor(
    private readonly s: SessionState,
    private readonly list: BranchList
  ) {}

  /** Counts the changes of the shown slice; a request while counting runs once more after it. */
  async count(): Promise<void> {
    this.requested = true;
    if (this.running) return;
    this.running = true;
    this.postRunning(true);
    try {
      while (this.requested) {
        this.requested = false;
        await this.pass(this.list.shown());
      }
    } finally {
      this.running = false;
      this.postRunning(false);
    }
  }

  /** One pass over a slice, portion by portion; a failed portion keeps its rows' quick status. */
  private async pass({ branches, generation }: ShownSlice): Promise<void> {
    const { devRef, mainRef, devFirstParentShas } = await this.s.refs.current();
    for (let i = 0; i < branches.length; i += BRANCH_CHANGES_CHUNK) {
      if (!this.list.isShown(generation)) return;
      const portion = branches.slice(i, i + BRANCH_CHANGES_CHUNK);
      let result;
      try {
        result = await computeMainStatusForBranches(this.s.git, portion, devRef, mainRef, devFirstParentShas);
      } catch {
        continue;
      }
      if (!this.list.isShown(generation) || !this.s.isActive()) return;
      if (result.statusByRef.size > 0) this.s.panel.postBranchMainStatus(Object.fromEntries(result.statusByRef));
      if (result.diffStatByRef.size > 0) this.s.panel.postBranchDiffStats(Object.fromEntries(result.diffStatByRef));
    }
  }

  private postRunning(running: boolean): void {
    if (this.s.isActive()) this.s.panel.postBranchChanges(running);
  }
}
