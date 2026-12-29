import type { DevFirstParentShas } from '../core/planner';
import { ReleaseConfig } from '../core/types';
import type { GitService, MergeEventDetails } from '../git/gitService';

/** main / dev refs with what follows from them; they change only with the repository (fetch / Pull / Refresh). */
export interface RepoRefsSnapshot {
  mainRef: string;
  devRef: string;
  /** parent sha → merge events of dev (see GitService.listMergeEvents) */
  mergeEvents: Map<string, MergeEventDetails[]>;
  devFirstParentShas: DevFirstParentShas;
}

/**
 * Which refs stand for main and dev, cached with dev's merge events and first-parent set — recomputing them
 * on every filter keystroke slowed the list and the chronology. invalidate() when the repository may change.
 */
export class RepoRefs {
  /** The promise, not its value: the callers that come together share one reading. */
  private snapshot: Promise<RepoRefsSnapshot> | null = null;

  constructor(
    private readonly git: GitService,
    private readonly config: ReleaseConfig
  ) {}

  /** Drops the cache (the branch list is re-read). */
  invalidate(): void {
    this.snapshot = null;
  }

  current(): Promise<RepoRefsSnapshot> {
    if (this.snapshot) return this.snapshot;
    const reading = this.read();
    this.snapshot = reading;
    // a failed reading is not kept: the next caller tries again
    reading.catch(() => {
      if (this.snapshot === reading) this.snapshot = null;
    });
    return reading;
  }

  private async read(): Promise<RepoRefsSnapshot> {
    const [mainRef, devRef] = await Promise.all([this.resolveMainRef(), this.resolveDevRef()]);
    const [mergeEvents, devFirstParentShas] = await Promise.all([this.git.listMergeEvents(devRef), this.git.buildDevFirstParentSet(devRef)]);
    return { mainRef, devRef, mergeEvents, devFirstParentShas };
  }

  /**
   * The main branch as the server has it (the section fetches it by itself), the local one when there is no server.
   * The release branch is cut from it and "already in main" is checked against it: one base for both, and no need
   * to open main and pull it first.
   */
  resolveMainRef(): Promise<string> {
    return this.resolveServerFirst(this.config.mainBranch);
  }

  /** The dev branch — the base of feature branches' own commits; falls back to main when there is no dev. */
  async resolveDevRef(): Promise<string> {
    const devRef = await this.resolveServerFirst(this.config.devBranch);
    return (await this.git.refExists(devRef)) ? devRef : this.resolveMainRef();
  }

  private async resolveServerFirst(branchName: string): Promise<string> {
    const remoteRef = `${this.config.remoteName}/${branchName}`;
    return (await this.git.refExists(remoteRef)) ? remoteRef : branchName;
  }
}
