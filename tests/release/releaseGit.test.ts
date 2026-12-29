import { describe, expect, it } from 'vitest'
import { RepoGate } from '../../src/main/release/git/repoGate'
import { parseWorkingState } from '../../src/main/release/git/workingState'
import { agoText, branchChoices, changeBlockedReason, emptyServerState, emptyWorkingState, filterChoices, releaseChecks, type ReadinessInput } from '../../src/shared/releaseGit'

describe('parseWorkingState', () => {
  it('the branch, its upstream and how far they went apart', () => {
    const s = parseWorkingState('# branch.oid 1\n# branch.head fix/a b\n# branch.upstream origin/fix/a\n# branch.ab +2 -3\n', false)
    expect(s).toEqual({ ...emptyWorkingState(), current: 'fix/a b', upstream: 'origin/fix/a', ahead: 2, behind: 3 })
  })
  it('staged, unstaged and untracked apart; an untracked file does not count as a tracked change', () => {
    const file = (xy: string) => `1 ${xy} N... 100644 100644 100644 a b f.txt`
    expect(parseWorkingState(file('M.'), false)).toMatchObject({ hasStaged: true, hasUnstaged: false, hasTracked: true })
    expect(parseWorkingState(file('.M'), false)).toMatchObject({ hasStaged: false, hasUnstaged: true, hasTracked: true })
    expect(parseWorkingState('? new.txt', false)).toMatchObject({ hasStaged: false, hasUnstaged: true, hasTracked: false })
  })
  it('no branch on a detached HEAD', () => {
    expect(parseWorkingState('# branch.head (detached)', true)).toMatchObject({ current: '', cherryPick: true })
  })
})

describe('changeBlockedReason', () => {
  it('a running operation, an unfinished cherry-pick, tracked changes — in this order; untracked files do not block', () => {
    const w = emptyWorkingState()
    expect(changeBlockedReason('pull', { ...w, hasTracked: true })).toBe('Получаем изменения…')
    expect(changeBlockedReason(null, { ...w, cherryPick: true, hasTracked: true })).toContain('cherry-pick')
    expect(changeBlockedReason(null, { ...w, hasTracked: true })).toContain('незакоммиченные')
    expect(changeBlockedReason(null, { ...w, hasUnstaged: true })).toBe('')
  })
})

describe('branches to switch to', () => {
  const branch = (name: string, isRemote: boolean) => ({ name, isRemote, lastCommitDate: '2026-01-01' })
  it('one entry per name; local when there is a local one', () => {
    expect(branchChoices([branch('a', true), branch('b', true), branch('a', false)]).map((c) => [c.name, c.local])).toEqual([['a', true], ['b', false]])
  })
  it('every word is needed; the pinned first in their order, the rest as they came', () => {
    const all = branchChoices(['fix/ABC-2', 'prod', 'feature/ABC-1', 'develop'].map((n) => branch(n, false)))
    expect(filterChoices(all, '', ['develop', 'prod']).map((c) => c.name)).toEqual(['develop', 'prod', 'fix/ABC-2', 'feature/ABC-1'])
    expect(filterChoices(all, 'abc fix', ['develop', 'prod']).map((c) => c.name)).toEqual(['fix/ABC-2'])
  })
})

it('agoText', () => {
  const now = 100 * 86_400_000
  expect([0, 5 * 60_000, 3 * 3_600_000, 12 * 86_400_000].map((d) => agoText(now - d, now))).toEqual(['только что', '5 мин назад', '3 ч назад', '12 дн назад'])
  expect(agoText(now + 5000, now)).toBe('только что')
})

describe('releaseChecks', () => {
  const now = 1_000_000_000
  const good: ReadinessInput = {
    now,
    server: { ...emptyServerState(), fetchedAt: now, mainRef: 'origin/main' },
    working: emptyWorkingState(),
    mainBranch: 'main',
    hasPlan: true,
    planInSync: true,
    planOutdated: false,
    conflicts: 0,
    conditional: 0,
    tasksWithoutBranch: 0,
  }
  const level = (over: Partial<ReadinessInput>, id: string) => releaseChecks({ ...good, ...over }).find((c) => c.id === id)?.level
  it('all is well', () => {
    expect(releaseChecks(good).map((c) => c.level)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok'])
  })
  it('each trouble is told', () => {
    expect(level({ server: { ...good.server, error: 'no network' } }, 'server')).toBe('warn')
    expect(level({ server: { ...good.server, fetchedAt: now - 2 * 3_600_000 } }, 'server')).toBe('warn')
    expect(level({ server: { ...good.server, mainUnpushed: 2 } }, 'unpushed')).toBe('warn')
    expect(level({ planOutdated: true }, 'plan')).toBe('warn')
    expect(level({ planInSync: false }, 'plan')).toBe('warn')
    expect(level({ conflicts: 1 }, 'conflicts')).toBe('warn')
    expect(level({ tasksWithoutBranch: 1 }, 'tasks')).toBe('warn')
    expect(level({ working: { ...good.working, hasTracked: true } }, 'folder')).toBe('bad')
  })
  it('no Jira release, no plan — nothing said of tasks and conflicts', () => {
    const ids = releaseChecks({ ...good, hasPlan: false, tasksWithoutBranch: null }).map((c) => c.id)
    expect(ids).toEqual(['server', 'plan', 'folder'])
  })
})

describe('RepoGate', () => {
  it('one operation at a time, in order; a failed one lets the next go', async () => {
    const gate = RepoGate.of('C:\\Repos\\gate-test')
    expect(RepoGate.of('c:/repos/gate-test/')).toBe(gate)
    const log: string[] = []
    gate.onChange = (op) => log.push(op ?? '-')
    let release = (): void => undefined
    const first = gate.run('pull', () => new Promise<void>((_, reject) => (release = () => reject(new Error('no')))))
    const second = gate.run('switch', async () => void log.push('work'))
    await new Promise((r) => setTimeout(r, 5))
    expect(log).toEqual(['pull'])
    release()
    await expect(first).rejects.toThrow('no')
    await second
    expect(log).toEqual(['pull', '-', 'switch', 'work', '-'])
  })
  it('a second fetch joins the running one', async () => {
    const gate = RepoGate.of('C:/repos/fetch-test')
    let runs = 0
    const fetch = async () => void (await new Promise((r) => setTimeout(r, 5)), runs++)
    await Promise.all([gate.fetchOnce(fetch), gate.fetchOnce(fetch)])
    expect(runs).toBe(1)
    await gate.fetchOnce(fetch)
    expect(runs).toBe(2)
  })
})
