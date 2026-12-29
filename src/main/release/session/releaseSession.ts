import type { GitOp, WorkingState } from '../../../shared/releaseGit';
import { remoteError } from '../../../shared/remoteError';
import { formatReleaseBranch, readProjects, saveProjects, type ReleaseContext } from '../config';
import { applyAll } from '../core/executor';
import { getBranchCommits } from '../core/planner';
import { ReleaseConfig } from '../core/types';
import { PanelContext, ReleasePanel, ReleasePanelHost } from '../panel';
import { BranchChanges } from './branchChanges';
import { BranchList } from './branchList';
import { PlanBuilder } from './planBuilder';
import { PlanChecks } from './planChecks';
import { PlanRestore } from './planRestore';
import { emptyPlanFor } from './planShapes';
import { ServerSync } from './serverSync';
import { SessionState } from './sessionState';

/**
 * One release session of a project in the "Релиз" section: opens the repository, serves the section's
 * commands (ReleasePanelHost) and composes the parts — the branch list, the plan builder, its checks and the
 * restore of an existing release branch — over one shared SessionState.
 */
export class ReleaseSession implements ReleasePanelHost {
  private readonly s: SessionState;
  private readonly branches: BranchList;
  private readonly changes: BranchChanges;
  private readonly checks: PlanChecks;
  private readonly builder: PlanBuilder;
  private readonly restore: PlanRestore;
  private readonly server: ServerSync;
  /** true once the repository is open — the section asks for the branches on load, maybe earlier. */
  private ready = false;

  constructor(context: ReleaseContext) {
    this.s = new SessionState(context, this);
    this.branches = new BranchList(this.s);
    this.changes = new BranchChanges(this.s, this.branches);
    this.checks = new PlanChecks(this.s);
    this.builder = new PlanBuilder(this.s, this.checks);
    this.restore = new PlanRestore(this.s, this.builder, this.checks);
    this.server = new ServerSync(this.s);
  }

  /** The section's command (the webview's postMessage) — handled while this session owns the section. */
  dispatch(message: { command: string } & Record<string, unknown>): Promise<void> {
    return this.s.panel.dispatch(message);
  }

  /** Shows the section for this session first — before any git call, so it reacts at once. */
  private showSection(projectContext: PanelContext | undefined): void {
    this.s.panel = ReleasePanel.createOrShow(this, projectContext);
    this.s.projectId = projectContext?.projectId;
  }

  /** Opens the repository of the project (its saved profile). */
  private async openRepository(config: ReleaseConfig): Promise<void> {
    await this.s.openRepository(config);
    this.ready = true;
    // an operation of this repository started before (the project was left meanwhile) is shown too
    const { gate } = this.s;
    gate.onChange = (op) => this.s.isActive() && this.s.panel.postGitOp(op);
    this.s.panel.postGitOp(gate.running);
    await this.s.git.pruneWorktrees();
  }

  /** The branches as they are on disk, then — beside the rest of the opening — what the server has new. */
  private async showBranches(): Promise<void> {
    const fetchNeeded = this.server.open().catch(() => false);
    await this.branches.refresh();
    if (await fetchNeeded) void this.bringFromServer(true).catch((err) => this.s.isActive() && this.s.panel.postError(remoteError(err)));
  }

  /** Fetches and shows what changed: the list, the open branch, a chronology that is out of date now. */
  private async bringFromServer(quiet: boolean): Promise<string> {
    const error = await this.server.fetch(quiet);
    if (!error) await this.server.moveBaseBranches();
    await this.postCurrentBranch();
    if ((await this.branches.refreshIfChanged()) && this.s.isActive()) this.s.panel.postPlanOutdated(await this.s.isPlanOutdated());
    return error;
  }

  /**
   * Opens the section — no checkout; the branches come when ready, the server's news after them. A build is restored
   * only when the CURRENT branch is a release branch (any release — they get more commits later); being on
   * dev means the user is not on the release right now.
   */
  async start(config: ReleaseConfig, projectContext?: PanelContext): Promise<void> {
    this.showSection(projectContext);
    try {
      await this.openRepository(config);
      const { current } = await this.postCurrentBranch();
      const shouldFinishPlan = await this.restore.adoptReleaseBranch(current);
      await this.showBranches();
      if (shouldFinishPlan) {
        if (this.s.isActive()) this.s.panel.postPlanBuilding();
        await this.restore.finish();
      }
      await this.warnIfCherryPickInProgress();
    } catch (err) {
      if (this.s.isActive()) this.s.panel.postError(remoteError(err));
    }
  }

  /** Continues the saved build (an explicit command) whatever branch the repository is on now. */
  async resume(config: ReleaseConfig, projectContext?: PanelContext): Promise<void> {
    this.showSection(projectContext);
    try {
      await this.openRepository(config);
      const state = await this.s.findUsablePersistedState();
      if (!state) {
        throw new Error('Нет сохранённой сборки релиза для этого репозитория (или её ветка больше не существует) — начните новую.');
      }
      this.s.adopt(state, (b) => emptyPlanFor(b));
      await this.postCurrentBranch();
      await this.showBranches();
      await this.restore.finish();
      await this.warnIfCherryPickInProgress();
    } catch (err) {
      if (this.s.isActive()) this.s.panel.postError(remoteError(err));
    }
  }

  private async warnIfCherryPickInProgress(): Promise<void> {
    if ((await this.s.git.isCherryPickInProgress()) && this.s.isActive()) {
      this.s.panel.postError(
        'В репозитории обнаружен незавершённый cherry-pick (вероятно, от прошлой сессии). ' +
          'Пока он не закончен, ветку сменить нельзя. ' +
          'Разрешите конфликт и нажмите «Продолжить сборку» — она продолжит с того же места, либо нажмите «Отменить сборку» ниже.'
      );
    }
  }

  /** The working folder's state — read anew each time (changes may come from a terminal). */
  private async postCurrentBranch(): Promise<WorkingState> {
    const working = await this.s.git.workingState();
    const { mainBranch, devBranch, staleBranchesLookbackReleases } = this.s.config;
    if (this.s.isActive()) this.s.panel.postCurrentBranch(working, mainBranch, devBranch, staleBranchesLookbackReleases);
    return working;
  }

  /** Runs a change of the repository alone; whatever came of it, the section then shows the folder as it is. */
  private async change<T>(op: GitOp, work: () => Promise<T>): Promise<T> {
    try {
      return await this.s.change(op, work);
    } finally {
      await this.postCurrentBranch().catch(() => undefined);
    }
  }

  /** A setting changed right in the section goes into the open project's profile. */
  private async saveToProject(patch: Partial<ReleaseConfig>): Promise<void> {
    if (!this.s.projectId) return;
    const projects = readProjects();
    const index = projects.findIndex((p) => p.id === this.s.projectId);
    if (index >= 0) {
      projects[index] = { ...projects[index], ...patch };
      await saveProjects(projects);
    }
  }

  /** "Обновить": what is on disk at once, then the server's news (it may ask to sign in — the person asked for it). */
  async onRefreshBranches(): Promise<void> {
    if (!this.ready) return;
    await this.postCurrentBranch();
    await this.branches.refresh();
    const error = await this.bringFromServer(false);
    if (error) throw new Error(`Не удалось обновить данные с сервера, показаны прежние.\n${error}`);
  }

  /** The section shown again: only the folder read anew (switched in a terminal meanwhile) — cheap, no list. */
  async onRefreshCurrentBranch(): Promise<void> {
    if (!this.ready) return;
    await this.postCurrentBranch();
  }

  async onFilterBranches(query: string): Promise<void> {
    await this.branches.filter(query);
  }

  async onSetBranchListLimit(limit: number, hideAlreadyInMain: boolean): Promise<void> {
    await this.branches.setLimit(limit, hideAlreadyInMain, (branchListLimit) => this.saveToProject({ branchListLimit }));
  }

  async onSetHideServiceBranches(hide: boolean): Promise<void> {
    await this.branches.setHideServiceBranches(hide);
  }

  /**
   * Checkout only (Pull is its own button). A release branch is adopted as on opening — unless it is the one
   * already shown with its plan; switching to another branch leaves the release and the plan alone. The list does
   * not depend on the open branch: it is not read again.
   */
  async onSwitchBranch(branchName: string): Promise<void> {
    const { s } = this;
    await this.change('switch', async () => {
      await s.git.assertCanChange();
      await s.git.checkoutBranch(branchName, s.config.remoteName);
    });
    const alreadyOnIt = s.releaseBranch === branchName && !!s.plan;
    if (alreadyOnIt || !(await this.restore.adoptReleaseBranch(branchName)) || !s.isActive()) return;
    // the list is not sent again — its ticks of the adopted release go by themselves
    if (s.selectedRefs.size) s.panel.postSelectedRefs([...s.selectedRefs]);
    s.panel.postPlanBuilding();
    await s.branchesRead;
    await this.restore.finish();
  }

  /**
   * Pull of the open branch: the server's data, then forward only. The branch cannot be switched under it: the whole
   * pull is one operation of the gate.
   */
  async onPullCurrentBranch(): Promise<void> {
    const { git, config } = this.s;
    await this.change('pull', async () => {
      const { current } = await git.assertCanChange();
      if (!current) throw new Error('Сейчас открыта не ветка, а отдельный коммит: сначала перейдите на ветку.');
      const error = await this.server.fetch(false);
      if (error) throw new Error(`Не удалось получить изменения с сервера, ничего не изменено.\n${error}`);
      await git.fastForwardCurrent(current, config.remoteName);
    });
    await this.server.moveBaseBranches();
    if ((await this.branches.refreshIfChanged()) && this.s.isActive()) this.s.panel.postPlanOutdated(await this.s.isPlanOutdated());
  }

  /** A branch's own commits for the list — always answered, or the row stays "loading" forever. */
  async onExpandBranch(ref: string): Promise<void> {
    const s = this.s;
    const branch = s.fullBranches.find((b) => b.ref === ref);
    if (!branch) {
      s.panel.postBranchCommits(ref, [], false);
      s.panel.postError(`Ветка ${ref} не найдена в текущем списке — попробуйте обновить список веток.`);
      return;
    }
    try {
      const { devRef, mainRef } = await s.refs.current();
      const { commits, truncated, forkedFrom } = await getBranchCommits(s.git, branch, devRef, mainRef, undefined, s.rules.extraBaseRefs(s.fullBranches));
      for (const commit of commits) Object.assign(commit, s.links.of(branch.name, commit.subject, commit.sha, null));
      if (!s.isActive()) return;
      s.panel.postBranchCommits(ref, commits, truncated, forkedFrom ?? null);
    } catch (err) {
      if (!s.isActive()) return;
      s.panel.postBranchCommits(ref, [], false);
      s.panel.postError(`Не удалось получить коммиты ветки ${branch.name}: ${remoteError(err)}`);
    }
  }

  /** Counts the line totals and the exact "in main" status of the shown branches — on request only. */
  async onCountBranchChanges(): Promise<void> {
    if (!this.ready) return;
    await this.changes.count();
  }

  /** The branches of a Jira release's tasks among all branches; the section adds them to its selection. */
  async onSelectTaskBranches(keys: string[], requestId: number): Promise<void> {
    const matches = await this.branches.taskBranches(keys);
    if (this.s.isActive()) this.s.panel.postTaskBranches(requestId, matches);
  }

  /** Previews the chronology of the picked branches (with the conflict check); git is not changed. */
  async onBuildPlan(selectedRefs: string[]): Promise<void> {
    if (selectedRefs.length === 0) throw new Error('Выберите хотя бы одну ветку.');
    this.s.selectedRefs = new Set(selectedRefs);
    await this.builder.rebuild();
  }

  /** Drops the chronology and the selection — start over without closing the section. */
  async onClearPlan(): Promise<void> {
    this.s.selectedRefs = new Set();
    this.s.plan = null;
    this.s.persist();
    this.s.panel.postPlan(null);
  }

  /** The forgotten branches window (in releases), saved to the project; used from the next build. */
  async onSetStaleBranchesLookback(n: number): Promise<void> {
    const normalized = Number.isFinite(n) && n > 0 ? Math.floor(n) : this.s.config.staleBranchesLookbackReleases;
    this.s.config.staleBranchesLookbackReleases = normalized;
    await this.saveToProject({ staleBranchesLookbackReleases: normalized });
  }

  async onToggleItem(sha: string, included: boolean): Promise<void> {
    const item = this.s.plan?.items.find((i) => i.sha === sha);
    if (item && !item.applied) {
      item.included = included;
      this.s.persist();
    }
  }

  /** Whether a release branch for the date exists already (from the loaded list, no git call). */
  async onCheckReleaseDate(releaseDate: string): Promise<void> {
    if (!this.s.isActive()) return;
    if (!releaseDate) {
      this.s.panel.postReleaseDateCheck('', false);
      return;
    }
    const branchName = formatReleaseBranch(this.s.config.releaseBranchPattern, releaseDate);
    this.s.panel.postReleaseDateCheck(branchName, this.s.fullBranches.some((b) => b.name === branchName));
  }

  /**
   * Creates (or reuses) the release branch from the server's main, whatever branch is open — the only step that needs
   * the date. The server is asked right before it: when main or a picked branch moved, the chronology is built anew
   * and the creation waits for another click — the person has not seen that chronology yet.
   */
  async onStartBuilding(releaseDate: string, thenBuild: boolean): Promise<void> {
    const s = this.s;
    if (!s.plan) throw new Error('Сначала постройте хронологию.');
    if (!releaseDate) throw new Error('Укажите дату релиза — она используется в имени релизной ветки.');
    const { plan } = s;
    const name = formatReleaseBranch(s.config.releaseBranchPattern, releaseDate);
    const created = await this.change('create', async () => {
      await s.git.assertCanChange();
      // no connection: the section shows how old its data is, the person decides
      await this.server.fetch(false);
      await this.branches.refreshIfChanged();
      const exists = (await s.git.branchExists(name)) || (await s.git.refExists(`${s.config.remoteName}/${name}`));
      if (!exists && (await s.isPlanOutdated())) return false;
      if (exists) await s.git.checkoutBranch(name, s.config.remoteName);
      else await s.git.createReleaseBranch(name, await s.refs.resolveMainRef());
      return true;
    });
    if (!created) {
      if (s.isActive()) s.panel.postPlanBuilding();
      await this.builder.rebuild();
      throw new Error('На сервере появились новые коммиты в основной или выбранных ветках. Хронология пересчитана: проверьте её и создайте ветку ещё раз.');
    }
    s.releaseBranch = name;
    plan.releaseBranch = name;
    s.persist();
    if (s.isActive()) s.panel.postPlan(plan);
    if (thenBuild) await this.onStartAuto();
  }

  /** The picks go only onto the release branch: another one open (and clean) — the release branch is opened first. */
  private async openReleaseBranch(releaseBranch: string): Promise<void> {
    const { git, config } = this.s;
    const state = await git.workingState();
    if (state.current === releaseBranch) {
      // an unfinished pick of this build is what the build continues
      if (!state.cherryPick) await git.assertCanChange();
      return;
    }
    if (state.cherryPick) throw new Error(`Не закончен cherry-pick в ветке ${state.current || 'без имени'}, а собирается ${releaseBranch}. Закончите или отмените его.`);
    await git.assertCanChange();
    await git.checkoutBranch(releaseBranch, config.remoteName);
  }

  /**
   * "Start the build": applies everything up to the first conflict; a click after resolving continues. A
   * switched project does not stop it (only its progress posts). The plan is rebuilt after — the branches may
   * have new commits, and applied is re-read from the release branch.
   */
  async onStartAuto(): Promise<void> {
    const plan = this.s.plan;
    if (!plan?.releaseBranch) throw new Error('Сначала создайте релизную ветку.');
    await this.change('build', async () => {
      await this.openReleaseBranch(plan.releaseBranch);
      await applyAll(this.s.git, plan, (ev) => {
        this.s.persist();
        if (this.s.isActive()) this.s.panel.postProgress(ev);
      });
    });
    await this.builder.rebuild();
  }

  /** The way out: aborts an unfinished cherry-pick. */
  async onAbortBuild(): Promise<void> {
    await this.change('abort', async () => {
      if (await this.s.git.isCherryPickInProgress()) await this.s.git.cherryPickAbort();
    });
    if (!this.s.isActive()) return;
    this.s.panel.postError('');
  }

  /** Publishes the built release branch (git push -u), then rebuilds the plan (new commits may have come). */
  async onPublishRelease(): Promise<void> {
    const plan = this.s.plan;
    if (!plan?.releaseBranch) throw new Error('Сначала соберите релиз.');
    await this.change('publish', () => this.s.git.pushBranch(this.s.config.remoteName, plan.releaseBranch));
    await this.builder.rebuild();
    if (!this.s.isActive()) return;
    this.s.panel.postPublished();
  }
}
