import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, type ReleaseContext } from '../../src/main/release/config'
import type { ProjectProfile } from '../../src/main/release/core/types'
import { GitService } from '../../src/main/release/git/gitService'
import { setReleaseSink, type ReleaseMessage } from '../../src/main/release/panel'
import { ReleaseSession } from '../../src/main/release/session'
import { testDir } from '../testTemp'

// (dozens of git processes a test: slow while the whole run loads the machine)
vi.setConfig({ testTimeout: 60_000 })

/** The release section against a "server": a bare repository, the person's clone and a colleague's one. */
let mine: string
let theirs: string
const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
function commit(cwd: string, name: string, text: string, subject = name): void {
  writeFileSync(join(cwd, name), text)
  git(cwd, 'add', '-A')
  git(cwd, 'commit', '-m', subject)
}
function setUp(cwd: string): void {
  for (const [k, v] of Object.entries({ 'user.name': 'Test', 'user.email': 'test@example.com', 'commit.gpgsign': 'false', 'core.autocrlf': 'false', 'core.editor': 'true' })) git(cwd, 'config', k, v)
}
/** A colleague's commit on a branch of the server. */
function theyPush(branch: string, name: string, from = `origin/${branch}`): void {
  git(theirs, 'fetch', 'origin')
  git(theirs, 'checkout', '-B', branch, '--no-track', from)
  commit(theirs, name, `${name}\n`)
  git(theirs, 'push', 'origin', branch)
}

beforeEach(() => {
  const root = testDir('release-server-')
  mine = join(root, 'mine')
  theirs = join(root, 'theirs')
  git(root, 'init', '--bare', '-b', 'main', 'server.git')
  // the line endings are set before the files come: the machine's own setting would make them look changed
  git(root, 'clone', '-c', 'core.autocrlf=false', 'server.git', 'theirs')
  setUp(theirs)
  git(theirs, 'checkout', '-B', 'main')
  commit(theirs, 'base.txt', 'base\n')
  git(theirs, 'push', 'origin', 'main', 'main:dev')
  git(root, 'clone', '-c', 'core.autocrlf=false', 'server.git', 'mine')
  setUp(mine)
  git(mine, 'branch', 'dev', '--track', 'origin/dev')
})

describe('pull and switch', () => {
  it('moves the branch forward', async () => {
    theyPush('main', 'new.txt')
    const service = new GitService(mine)
    await service.fetchRemote('origin', true)
    await service.fastForwardCurrent('main', 'origin')
    expect(git(mine, 'rev-parse', 'HEAD')).toBe(git(theirs, 'rev-parse', 'main'))
    expect(await service.lastFetchAt()).toBeGreaterThan(Date.now() - 60_000)
  })
  it('branches that went apart are explained and left alone', async () => {
    theyPush('main', 'new.txt')
    commit(mine, 'own.txt', 'own\n')
    const head = git(mine, 'rev-parse', 'HEAD')
    const service = new GitService(mine)
    await service.fetchRemote('origin', true)
    await expect(service.fastForwardCurrent('main', 'origin')).rejects.toThrow('разошлась')
    expect(git(mine, 'rev-parse', 'HEAD')).toBe(head)
    expect(git(mine, 'status', '--porcelain')).toBe('')
  })
  it('another branch opened meanwhile (a terminal): nothing is merged into it', async () => {
    theyPush('main', 'new.txt')
    const service = new GitService(mine)
    await service.fetchRemote('origin', true)
    git(mine, 'checkout', 'dev')
    const head = git(mine, 'rev-parse', 'HEAD')
    await expect(service.fastForwardCurrent('main', 'origin')).rejects.toThrow('другую ветку')
    expect(git(mine, 'rev-parse', 'HEAD')).toBe(head)
  })
  it('a branch that is only on the server gets a local one following it', async () => {
    theyPush('fix/ABC-7', 'fix.txt', 'origin/dev')
    const service = new GitService(mine)
    await service.fetchRemote('origin', true)
    await service.checkoutBranch('fix/ABC-7', 'origin')
    expect(await service.workingState()).toMatchObject({ current: 'fix/ABC-7', upstream: 'origin/fix/ABC-7' })
  })
  it('a failed fetch tells git\'s own reason', async () => {
    git(mine, 'remote', 'set-url', 'origin', join(mine, 'nowhere.git'))
    await expect(new GitService(mine).fetchRemote('origin', true)).rejects.toThrow(/^fatal:/)
  })
})

describe('the session', () => {
  let messages: ReleaseMessage[]
  const last = (command: string): any => messages.filter((m) => m.command === command).at(-1)
  const errors = (): string[] => messages.filter((m) => m.command === 'error' && m.message).map((m) => String(m.message))
  const until = async (what: () => boolean): Promise<void> => vi.waitFor(() => expect(what()).toBe(true), { timeout: 30_000, interval: 50 })

  /** Opens the project; the server's data is asked for because the clone has never fetched. */
  async function open(): Promise<ReleaseSession> {
    messages = []
    setReleaseSink((m) => messages.push(m))
    const state = new Map<string, unknown>()
    const context = { workspaceState: { get: (k: string) => state.get(k), update: async (k: string, v: unknown) => void state.set(k, v) } } as unknown as ReleaseContext
    const session = new ReleaseSession(context)
    const project = { ...DEFAULT_CONFIG, id: 'p', name: 'p', repositoryPath: mine } as ProjectProfile
    await session.start(project, { projectId: 'p', projectName: 'p' })
    await until(() => last('serverState')?.state.fetchedAt > 0 && !last('serverState').state.fetching)
    return session
  }
  const refs = (): string[] => (last('branches')?.branches ?? []).map((b: { ref: string }) => b.ref)

  it('opening brings a new fix/ branch and moves the closed dev forward, the open branch stays the same', async () => {
    theyPush('dev', 'dev.txt')
    theyPush('fix/ABC-7', 'fix.txt', 'origin/dev')
    const session = await open()
    await until(() => refs().includes('origin/fix/ABC-7'))
    expect(git(mine, 'branch', '--show-current')).toBe('main')
    expect(git(mine, 'rev-parse', 'dev')).toBe(git(theirs, 'rev-parse', 'dev'))
    await session.dispatch({ command: 'selectTaskBranches', keys: ['ABC-7'], requestId: 1 })
    expect(last('taskBranches').matches[0].branches).toMatchObject([{ name: 'fix/ABC-7', exact: true }])
    expect(errors()).toEqual([])
  })

  it('a pull and a switch asked for at once go one after the other', async () => {
    const session = await open()
    theyPush('main', 'new.txt')
    await Promise.all([session.dispatch({ command: 'pullCurrentBranch' }), session.dispatch({ command: 'switchBranch', branch: 'dev' })])
    expect(errors()).toEqual([])
    expect(git(mine, 'branch', '--show-current')).toBe('dev')
    expect(git(mine, 'rev-parse', 'main')).toBe(git(theirs, 'rev-parse', 'main'))
    expect(git(mine, 'status', '--porcelain')).toBe('')
    expect(last('gitOp').op).toBeNull()
  })

  it('the release is made from the server\'s main with another branch open; news of main ask for another look', async () => {
    theyPush('fix/ABC-7', 'fix.txt', 'origin/dev')
    const session = await open()
    await until(() => refs().includes('origin/fix/ABC-7'))
    await session.dispatch({ command: 'switchBranch', branch: 'dev' })
    await session.dispatch({ command: 'buildPlan', selectedRefs: ['origin/fix/ABC-7'] })
    expect(last('planBuilt').plan).toMatchObject({ mainBranch: 'origin/main', items: [{ branch: 'fix/ABC-7' }] })

    theyPush('main', 'main-new.txt')
    await session.dispatch({ command: 'startBuilding', releaseDate: '2026-01-02', thenBuild: true })
    expect(errors().at(-1)).toContain('Хронология пересчитана')
    expect(git(mine, 'branch', '--list', 'release/*')).toBe('')

    await session.dispatch({ command: 'startBuilding', releaseDate: '2026-01-02', thenBuild: true })
    expect(git(mine, 'branch', '--show-current')).toBe('release/release-2026-01-02')
    expect(git(mine, 'ls-files').split('\n')).toEqual(['base.txt', 'fix.txt', 'main-new.txt'])
    expect(git(mine, 'rev-parse', 'HEAD~1')).toBe(git(theirs, 'rev-parse', 'main'))
  })

  it('the build goes onto the release branch only, whatever is open', async () => {
    theyPush('fix/ABC-7', 'fix.txt', 'origin/dev')
    const session = await open()
    await until(() => refs().includes('origin/fix/ABC-7'))
    await session.dispatch({ command: 'buildPlan', selectedRefs: ['origin/fix/ABC-7'] })
    await session.dispatch({ command: 'startBuilding', releaseDate: '2026-01-02', thenBuild: false })
    git(mine, 'checkout', 'dev')
    const dev = git(mine, 'rev-parse', 'dev')
    await session.dispatch({ command: 'startAuto' })
    expect(git(mine, 'rev-parse', 'dev')).toBe(dev)
    expect(git(mine, 'branch', '--show-current')).toBe('release/release-2026-01-02')
    expect(git(mine, 'ls-files').split('\n')).toContain('fix.txt')
  })

  it('uncommitted changes stop a switch and stay; an untracked file does not', async () => {
    const session = await open()
    writeFileSync(join(mine, 'untracked.txt'), 'x')
    await session.dispatch({ command: 'switchBranch', branch: 'dev' })
    expect(git(mine, 'branch', '--show-current')).toBe('dev')
    writeFileSync(join(mine, 'base.txt'), 'changed\n')
    await session.dispatch({ command: 'switchBranch', branch: 'main' })
    expect(errors().at(-1)).toContain('незакоммиченные')
    expect(git(mine, 'branch', '--show-current')).toBe('dev')
    expect(git(mine, 'status', '--porcelain')).toContain('base.txt')
  })
})
