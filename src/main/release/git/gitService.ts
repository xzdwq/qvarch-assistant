import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ConflictSourceAnalyzer } from './conflictAnalyzer';
import { ConflictSourceAnalysis } from './conflictText';
import { GitHistory } from './gitHistory';
import { COMMIT_FORMAT, FirstParentCommit, findPreviousReleaseMerge, parseCommitRecord, splitRecords } from './gitRecords';

export { mainSubjectDateKey } from './gitRecords';
export type { FirstParentCommit, MergeEventDetails } from './gitRecords';

/**
 * How deep the release branch's own first-parent history is walked looking for the previous release's merge
 * (see resolveReleaseBranchBaseRef) — room for several releases fast-forwarded into main in a row.
 */
const RELEASE_BRANCH_FF_BOUNDARY_WALK_CAP = 2000;

/** A cherry-pick stopped on a real conflict (files left to resolve). */
export class GitConflictError extends Error {
  constructor(
    message: string,
    public readonly sha: string
  ) {
    super(message);
  }
}

/**
 * The release builder's git: the history queries (GitHistory) plus what changes the repository — branches,
 * pull/push, worktrees for the dry-run, cherry-picks — the release branch's own commits and the conflict
 * analysis (ConflictSourceAnalyzer).
 */
export class GitService extends GitHistory {
  private readonly conflicts = new ConflictSourceAnalyzer(this);

  /** Opens a branch; one that is only on the server gets a local branch that follows it. */
  async checkoutBranch(name: string, remoteName: string): Promise<void> {
    const remoteRef = `${remoteName}/${name}`;
    if (!(await this.branchExists(name)) && (await this.refExists(remoteRef))) await this.git.raw(['checkout', '-b', name, '--track', remoteRef]);
    else await this.git.raw(['checkout', name, '--']);
  }

  async hasRemote(remoteName: string): Promise<boolean> {
    return (await this.git.raw(['remote'])).split(/\r?\n/).includes(remoteName);
  }

  /**
   * Downloads every branch of the remote. Neither the folder nor the current branch changes. `quiet` — asked by the
   * app itself: no sign-in window. Branches deleted on the server stay (no --prune): a release may still need them.
   */
  async fetchRemote(remoteName: string, quiet: boolean): Promise<void> {
    await this.runLoud([...(quiet ? ['-c', 'credential.interactive=false'] : []), 'fetch', '--progress', '--no-auto-gc', remoteName]);
  }

  /** When the last fetch brought something in (ms); null — never. A failed one leaves the file empty. */
  async lastFetchAt(): Promise<number | null> {
    try {
      const file = resolve(this.repoPath, (await this.git.raw(['rev-parse', '--git-path', 'FETCH_HEAD'])).trim());
      const { size, mtimeMs } = await stat(file);
      return size > 0 ? mtimeMs : null;
    } catch {
      return null;
    }
  }

  /** How far two refs went apart. */
  async aheadBehind(ref: string, other: string): Promise<{ ahead: number; behind: number }> {
    const [ahead, behind] = (await this.git.raw(['rev-list', '--left-right', '--count', `${ref}...${other}`])).trim().split(/\s+/).map(Number);
    return { ahead, behind };
  }

  /**
   * The second half of a pull: moves the open branch up to its upstream, forward only — no merge commit, no rebase.
   * `branch` — the one the pull was asked for; branches that went apart are explained and left alone.
   */
  async fastForwardCurrent(branch: string, remoteName: string): Promise<void> {
    const state = await this.assertCanChange();
    if (state.current !== branch) throw new Error(`Пока шла загрузка, открыли другую ветку (${state.current || 'без имени'}). Ничего не изменено.`);
    let upstream = state.upstream;
    if (!upstream) {
      upstream = `${remoteName}/${branch}`;
      if (!(await this.refExists(upstream))) throw new Error(`Ветки ${branch} нет на сервере: получать нечего.`);
      await this.git.raw(['branch', `--set-upstream-to=${upstream}`, branch]);
    } else if (!(await this.refExists(upstream))) {
      throw new Error(`Ветки ${upstream} больше нет на сервере: получать нечего.`);
    }
    const { ahead, behind } = await this.aheadBehind('HEAD', upstream);
    if (!behind) return;
    if (ahead) {
      throw new Error(
        `Ветка ${branch} разошлась с сервером: своих коммитов ${ahead}, на сервере новых ${behind}. ` +
          'Ничего не изменено. Объедините их сами (merge или rebase) в терминале или редакторе.'
      );
    }
    await this.git.raw(['merge', '--ff-only', upstream]);
  }

  /** Moves a local branch that is not open anywhere up to its server twin; git refuses anything but forward. */
  async fastForwardClosed(branch: string, remoteName: string): Promise<void> {
    await this.runLoud(['fetch', '--no-write-fetch-head', '--no-tags', '--no-prune', '.', `refs/remotes/${remoteName}/${branch}:refs/heads/${branch}`]);
  }

  /**
   * Creates the release branch from baseRef; throws when it exists. `--no-track` is a must: from a remote
   * branch git would set the upstream to it (main), and the editor's "Sync" would then push the release
   * commits straight into main on the remote.
   */
  async createReleaseBranch(name: string, baseRef: string): Promise<void> {
    if (await this.branchExists(name)) {
      throw new Error(`Ветка ${name} уже существует. Используйте "продолжить сборку релиза", чтобы дособрать её.`);
    }
    await this.git.raw(['checkout', '-b', name, '--no-track', baseRef]);
  }

  /** Publishes the release branch (`git push -u`). */
  async pushBranch(remoteName: string, branchName: string): Promise<void> {
    await this.git.push(['-u', remoteName, branchName]);
  }

  /** A temporary detached worktree on ref — the dry-run's safe place for cherry-picks. */
  async addWorktree(path: string, ref: string): Promise<void> {
    await this.git.raw(['worktree', 'add', '--detach', path, ref]);
  }

  async removeWorktree(path: string): Promise<void> {
    try {
      await this.git.raw(['worktree', 'remove', '--force', path]);
    } catch {
      // the folder may be gone already
    }
  }

  /** Drops orphaned worktree entries (e.g. the app closed in the middle of a dry-run). */
  async pruneWorktrees(): Promise<void> {
    try {
      await this.git.raw(['worktree', 'prune']);
    } catch {
      // not critical
    }
  }

  /**
   * Cherry-picks one integration commit (`-m 1` for a merge). 'empty' — its content is already in the target:
   * git fails then too, but with no conflicting files; that pick is skipped so nothing stays half-done.
   */
  async cherryPickIntegrationCommit(commit: FirstParentCommit): Promise<'applied' | 'empty'> {
    try {
      if (commit.parents.length > 1) {
        await this.git.raw(['cherry-pick', '-m', '1', commit.sha]);
      } else {
        await this.git.raw(['cherry-pick', commit.sha]);
      }
      return 'applied';
    } catch (err) {
      return this.settleFailedCherryPick(
        commit,
        err,
        `Конфликт при cherry-pick коммита ${commit.sha.slice(0, 8)} ("${commit.subject}"). ` +
          'Разрешите конфликт в рабочем каталоге, затем продолжите сборку релиза.'
      );
    }
  }

  /** Continues the cherry-pick already started (the user resolved the conflict by hand); same outcomes. */
  async continueCherryPick(commit: FirstParentCommit): Promise<'applied' | 'empty'> {
    try {
      await this.git.raw(['cherry-pick', '--continue']);
      return 'applied';
    } catch (err) {
      return this.settleFailedCherryPick(
        commit,
        err,
        `Конфликт коммита ${commit.sha.slice(0, 8)} ("${commit.subject}") разрешён не полностью. ` +
          'Разрешите оставшиеся конфликты в рабочем каталоге и нажмите "Начать сборку" ещё раз.'
      );
    }
  }

  /**
   * A failed pick: conflicting files — a GitConflictError; really empty (this pick is in progress and changes
   * nothing) — skipped. Anything else (a hook, signing, a file in the way, no user name) is git's own error and
   * nothing is touched: `--skip` would throw away a conflict resolved by hand.
   */
  private async settleFailedCherryPick(commit: FirstParentCommit, cause: unknown, conflictMessage: string): Promise<'empty'> {
    if ((await this.conflictedFiles()).length > 0) throw new GitConflictError(conflictMessage, commit.sha);
    if ((await this.cherryPickHeadSha()) !== commit.sha || (await this.hasTrackedChanges())) throw cause;
    await this.cherryPickSkip();
    return 'empty';
  }

  /** Does the index or a tracked file differ from HEAD? */
  private async hasTrackedChanges(): Promise<boolean> {
    return (await this.git.raw(['status', '--porcelain', '--untracked-files=no'])).trim() !== '';
  }

  async isCherryPickInProgress(): Promise<boolean> {
    return (await this.cherryPickHeadSha()) !== null;
  }

  async cherryPickAbort(): Promise<void> {
    await this.git.raw(['cherry-pick', '--abort']);
  }

  async cherryPickSkip(): Promise<void> {
    await this.git.raw(['cherry-pick', '--skip']);
  }

  /** See ConflictSourceAnalyzer. */
  analyzeConflictSource(worktreePath: string, file: string, baseRef: string, devRef: string, itemSha: string): Promise<ConflictSourceAnalysis> {
    return this.conflicts.analyze(worktreePath, file, baseRef, devRef, itemSha);
  }

  /**
   * The release branch's own commits: what it has and main had not right before the branch went in (see
   * resolveReleaseBranchBaseRef). Shown when there is no saved plan for it. otherReleaseBranchTips — tips of
   * the other existing release branches (the session knows their name pattern).
   */
  async releaseBranchOwnCommits(
    releaseBranch: string,
    mainRef: string,
    maxCount: number,
    otherReleaseBranchTips: Set<string> = new Set()
  ): Promise<FirstParentCommit[]> {
    const baseRef = await this.resolveReleaseBranchBaseRef(releaseBranch, mainRef, otherReleaseBranchTips);
    const raw = await this.git.raw(['log', releaseBranch, '--not', baseRef, '--no-merges', `--max-count=${maxCount}`, `--pretty=format:${COMMIT_FORMAT}%x1e`]);
    return splitRecords(raw).map(parseCommitRecord);
  }

  /**
   * What to compare the release branch with. Once it went into main, `--not mainRef` sees nothing of its own:
   * - merged by a merge commit: that merge's first parent (main right before) — the merge is the one whose
   *   NON-first parent is the tip (the tip may also be the first parent of the next release's merge);
   * - fast-forwarded: the nearest merge on its own chain whose non-first parent is another existing release
   *   branch's tip (any merge, or any PR merge, has proven wrong — admin merges and unrelated PRs sit between);
   * - otherwise (not released yet — the usual case) mainRef as is.
   */
  private async resolveReleaseBranchBaseRef(releaseBranch: string, mainRef: string, otherReleaseBranchTips: Set<string>): Promise<string> {
    try {
      const releaseTip = await this.resolveRef(releaseBranch);
      const mainMergeEvents = await this.listMergeEvents(mainRef);
      const mergeEvent = (mainMergeEvents.get(releaseTip) ?? []).find((ev) => ev.parents[0] !== releaseTip);
      if (mergeEvent) return mergeEvent.parents[0];
      if (await this.isAncestor(releaseBranch, mainRef)) {
        // walked from the tip back (the chain is oldest-first), so the nearest merge wins, not an ancient one
        const { commits } = await this.firstParentChain(releaseTip, RELEASE_BRANCH_FF_BOUNDARY_WALK_CAP);
        const boundary = findPreviousReleaseMerge(commits, releaseTip, otherReleaseBranchTips);
        if (boundary) return boundary.sha;
      }
      return mainRef;
    } catch {
      return mainRef;
    }
  }
}
