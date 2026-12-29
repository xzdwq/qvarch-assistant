import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import simpleGit, { SimpleGit } from 'simple-git';
import { changeBlockedReason, type WorkingState } from '../../../shared/releaseGit';
import { parseWorkingState, WORKING_STATE_ARGS } from './workingState';

/** A git process silent this long (credentials, GPG, a stuck pipe) is killed. */
const GIT_IDLE_TIMEOUT_MS = 120000;

/** git's own complaint out of its stderr: the progress of a download left out. */
function gitErrorText(stderr: string): string {
  const lines = stderr.split(/[\r\n]+/).filter((l) => l.trim());
  const complaints = lines.filter((l) => /^(fatal|error|remote: error)/i.test(l));
  return (complaints.length ? complaints : lines.slice(-3)).join('\n') || 'git завершился с ошибкой.';
}

/**
 * The repository at its lowest level: running git (simple-git, raw spawns piped into `git patch-id`) and the
 * cheap questions about refs and the working tree. GitHistory and GitService build on it.
 */
export class GitRepo {
  protected readonly git: SimpleGit;
  protected readonly repoPath: string;

  constructor(repoPath: string) {
    this.repoPath = repoPath;
    // An idle timeout kills a git process that hangs silently (waiting for credentials, GPG…) instead of a
    // promise that never settles. 2 minutes, not less: big history walks (the "already in main" indexes over
    // old release branches) legitimately run past 25 s on Windows.
    this.git = simpleGit(repoPath, { timeout: { block: GIT_IDLE_TIMEOUT_MS } });
  }

  /** A raw git call — the analyzers built on this repository use it. */
  raw(args: string[]): Promise<string> {
    return this.git.raw(args);
  }

  /**
   * Runs git and collects its stdout, optionally fed by another process's stdout (pipes like
   * `git log -p | git patch-id`). A spawn error of either process (e.g. ENAMETOOLONG on a long argument list)
   * counts as a non-zero exit — callers already treat that as an empty result.
   */
  private spawnCapture(args: string[], sourceProc?: ChildProcessWithoutNullStreams): Promise<{ stdout: string; code: number }> {
    return new Promise((resolve) => {
      const proc = spawn('git', args, { cwd: this.repoPath });
      let stdout = '';
      let settled = false;
      // the same idle timeout as simple-git's: a silent pipe is killed, the caller gets an empty result
      let idle: ReturnType<typeof setTimeout> | undefined;
      const armIdle = () => {
        clearTimeout(idle);
        idle = setTimeout(() => {
          sourceProc?.kill();
          proc.kill();
          settle({ stdout: '', code: 1 });
        }, GIT_IDLE_TIMEOUT_MS);
      };
      const settle = (result: { stdout: string; code: number }) => {
        clearTimeout(idle);
        if (settled) return;
        settled = true;
        resolve(result);
      };
      armIdle();
      sourceProc?.stdout.on('data', armIdle);
      proc.stdout.on('data', (d) => {
        armIdle();
        stdout += d;
      });
      proc.stderr.on('data', () => {
        // ignored on purpose — callers handle the empty result
      });
      if (sourceProc) {
        sourceProc.stdout.pipe(proc.stdin);
        sourceProc.on('error', () => settle({ stdout, code: 1 }));
      } else {
        proc.stdin.end();
      }
      proc.on('error', () => settle({ stdout, code: 1 }));
      proc.on('close', (code) => settle({ stdout, code: code ?? 0 }));
    });
  }

  /** `git <sourceArgs> | git patch-id --stable`. */
  protected pipeIntoPatchId(sourceArgs: string[]): Promise<{ stdout: string; code: number }> {
    const sourceProc = spawn('git', sourceArgs, { cwd: this.repoPath });
    return this.spawnCapture(['patch-id', '--stable'], sourceProc);
  }

  async assertRepo(): Promise<void> {
    const isRepo = await this.git.checkIsRepo();
    if (!isRepo) {
      throw new Error('Указанный путь не является git-репозиторием.');
    }
  }

  /** The working folder: the branch against its upstream, what is not committed, an unfinished cherry-pick. */
  async workingState(): Promise<WorkingState> {
    const [raw, cherryPickHead] = await Promise.all([this.git.raw(WORKING_STATE_ARGS), this.cherryPickHeadSha()]);
    return parseWorkingState(raw, cherryPickHead !== null);
  }

  /**
   * Throws, with the reason, when the branch must not be changed now. Untracked files are fine: git itself
   * refuses to overwrite one, and nothing is changed then.
   */
  async assertCanChange(): Promise<WorkingState> {
    const state = await this.workingState();
    const reason = changeBlockedReason(null, state);
    if (reason) throw new Error(`${reason}.`);
    return state;
  }

  /**
   * The sha of a cherry-pick started but not finished (CHERRY_PICK_HEAD), or null. More reliable than
   * conflicting files: after `git add` there are none, yet the pick still waits for --continue.
   */
  async cherryPickHeadSha(): Promise<string | null> {
    try {
      const out = await this.git.raw(['rev-parse', '--verify', 'CHERRY_PICK_HEAD']);
      return out.trim() || null;
    } catch {
      return null;
    }
  }

  /**
   * git run for its effect, stdout ignored: rejects with git's own error. `--progress` output keeps a long
   * download from looking silent (the idle timeout).
   */
  protected runLoud(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn('git', args, { cwd: this.repoPath, windowsHide: true });
      let stderr = '';
      let timedOut = false;
      let idle: ReturnType<typeof setTimeout> | undefined;
      const armIdle = () => {
        clearTimeout(idle);
        idle = setTimeout(() => {
          timedOut = true;
          proc.kill();
        }, GIT_IDLE_TIMEOUT_MS);
      };
      armIdle();
      proc.stdin.end();
      proc.stdout.on('data', armIdle);
      proc.stderr.on('data', (d) => {
        armIdle();
        stderr += d;
      });
      proc.on('error', (err) => {
        clearTimeout(idle);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(idle);
        if (code === 0) resolve();
        else reject(new Error(timedOut ? 'git долго не отвечает — операция остановлена.' : gitErrorText(stderr)));
      });
    });
  }

  async conflictedFiles(): Promise<string[]> {
    const status = await this.git.status();
    return status.conflicted;
  }

  async resolveRef(ref: string): Promise<string> {
    return (await this.git.revparse([ref])).trim();
  }

  /** A commit's author date — to pick the nearest of several fork points. */
  async commitAuthorDate(sha: string): Promise<string> {
    return (await this.git.raw(['log', '-1', '--pretty=%aI', sha])).trim();
  }

  async refExists(ref: string): Promise<boolean> {
    try {
      await this.git.revparse(['--verify', `${ref}^{commit}`]);
      return true;
    } catch {
      return false;
    }
  }

  async branchExists(name: string): Promise<boolean> {
    const branches = await this.git.branch(['--list', name]);
    return Object.keys(branches.branches).length > 0;
  }

  /**
   * Whether ancestorRef is in descendantRef's history. Not `merge-base --is-ancestor`: it answers only by the
   * exit code with no output, and simple-git does not throw on that — it came out true for any two refs.
   * Comparing plain `merge-base` output with the ancestor's sha answers through stdout instead.
   */
  async isAncestor(ancestorRef: string, descendantRef: string): Promise<boolean> {
    try {
      const [ancestorSha, mergeBaseSha] = await Promise.all([
        this.resolveRef(ancestorRef),
        this.git.raw(['merge-base', ancestorRef, descendantRef]).then((s) => s.trim()),
      ]);
      return mergeBaseSha === ancestorSha;
    } catch {
      return false;
    }
  }

  /**
   * `git merge-base`, failing loudly when the branches share no history: git then exits 1 with empty output,
   * simple-git returns '', and `''..ref` would mean `HEAD..ref` — the whole history down to the root.
   */
  async mergeBase(a: string, b: string): Promise<string> {
    const result = (await this.git.raw(['merge-base', a, b])).trim();
    if (!result) {
      throw new Error(`У веток ${a} и ${b} нет общего предка (не связаны общей историей).`);
    }
    return result;
  }
}
