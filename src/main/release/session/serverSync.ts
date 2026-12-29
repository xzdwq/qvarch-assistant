import { FRESH_FETCH_MS, emptyServerState, isFetchOld, type ServerState } from '../../../shared/releaseGit';
import { remoteError } from '../../../shared/remoteError';
import type { SessionState } from './sessionState';

/**
 * The server's data of the open project: one `git fetch` instead of opening dev and main in turn and pulling each.
 * It tells the section how fresh the data is and moves the local main and dev up after it.
 */
export class ServerSync {
  private state: ServerState = emptyServerState();

  constructor(private readonly s: SessionState) {}

  /** The project was opened: shows what is known already; true — the data is old enough to ask for it again. */
  async open(): Promise<boolean> {
    const [hasRemote, fetchedAt] = await Promise.all([this.s.git.hasRemote(this.s.config.remoteName), this.s.git.lastFetchAt()]);
    await this.show({ hasRemote, fetchedAt });
    return hasRemote && isFetchOld(fetchedAt, Date.now(), FRESH_FETCH_MS);
  }

  /**
   * Downloads the server's data; '' — done (or there is no server), else why not. Never throws: the section works on
   * the data it has. `quiet` — not asked for by the person: no sign-in window.
   */
  async fetch(quiet: boolean): Promise<string> {
    if (!this.state.hasRemote) return '';
    const { git, gate, config } = this.s;
    await this.show({ fetching: true });
    let error = '';
    const download = () => gate.fetchOnce(() => git.fetchRemote(config.remoteName, quiet));
    const joined = gate.isFetching;
    try {
      // the running one may be the app's own, which must not ask to sign in: the person's request tries by itself then
      await download().catch((err) => {
        if (quiet || !joined) throw err;
        return download();
      });
    } catch (err) {
      error = remoteError(err);
    }
    this.s.refs.invalidate();
    await this.show({ fetching: false, error: error || null, ...(error ? {} : { fetchedAt: Date.now() }) });
    return error;
  }

  /**
   * The local main and dev moved up to the server, forward only. The one open in the folder — only when nothing is
   * uncommitted there; whatever git refuses (went apart, open in another worktree) is left as it is.
   */
  async moveBaseBranches(): Promise<void> {
    const { git, config } = this.s;
    if (!this.state.hasRemote) return;
    for (const branch of new Set([config.mainBranch, config.devBranch])) {
      try {
        const remoteRef = `${config.remoteName}/${branch}`;
        if (!(await git.branchExists(branch)) || !(await git.refExists(remoteRef))) continue;
        const { ahead, behind } = await git.aheadBehind(branch, remoteRef);
        if (ahead || !behind) continue;
        await this.s.change('sync', async () => {
          const { current } = await git.workingState();
          if (current === branch) await git.fastForwardCurrent(branch, config.remoteName);
          else await git.fastForwardClosed(branch, config.remoteName);
        });
      } catch {
        // stays behind: the release is counted from the server's branch anyway
      }
    }
    await this.show({});
  }

  /** Takes the change in and tells the section, with main as it is now. */
  private async show(patch: Partial<ServerState>): Promise<void> {
    Object.assign(this.state, patch);
    const { git, refs, config } = this.s;
    const mainRef = await refs.resolveMainRef();
    let mainUnpushed = 0;
    if (mainRef !== config.mainBranch && (await git.branchExists(config.mainBranch))) {
      mainUnpushed = (await git.aheadBehind(config.mainBranch, mainRef).catch(() => ({ ahead: 0 }))).ahead;
    }
    Object.assign(this.state, { mainRef, mainUnpushed });
    if (this.s.isActive()) this.s.panel.postServerState(this.state);
  }
}
