import type { GitOp } from '../../../shared/releaseGit';

/**
 * The gate of a repository: what changes it goes one at a time. A checkout in the middle of a pull made git merge
 * onto another branch ("Cannot fast-forward your working tree"). Reading never waits here; `git fetch` touches
 * neither the folder nor the branch, so it has its own single flight. One gate per folder, shared by its sessions.
 */
export class RepoGate {
  private static readonly byRepo = new Map<string, RepoGate>();

  static of(repoPath: string): RepoGate {
    const key = repoPath.replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase();
    let gate = RepoGate.byRepo.get(key);
    if (!gate) RepoGate.byRepo.set(key, (gate = new RepoGate()));
    return gate;
  }

  /** The operation running now; null — the repository is free. */
  running: GitOp | null = null;
  /** Told of every change of `running` — the session that shows the repository now. */
  onChange: (op: GitOp | null) => void = () => {};
  private tail: Promise<unknown> = Promise.resolve();
  private fetching: Promise<void> | null = null;

  /** Runs `work` after the operations before it; one that failed does not stop the next. */
  run<T>(op: GitOp, work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      this.set(op);
      try {
        return await work();
      } finally {
        this.set(null);
      }
    });
    this.tail = result.catch(() => undefined);
    return result;
  }

  get isFetching(): boolean {
    return this.fetching !== null;
  }

  /** One fetch at a time: a second request joins the running one. */
  fetchOnce(fetch: () => Promise<void>): Promise<void> {
    this.fetching ??= fetch().finally(() => (this.fetching = null));
    return this.fetching;
  }

  private set(op: GitOp | null): void {
    this.running = op;
    this.onChange(op);
  }
}
