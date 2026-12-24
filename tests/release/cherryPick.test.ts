import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GitConflictError, GitService } from '../../src/main/release/git/gitService'
import { testDir } from '../testTemp'

// (dozens of git processes a test: slow while the whole run loads the machine)
vi.setConfig({ testTimeout: 60_000 })

/** Cherry-picks on a real repository made for each test in the temp folder: what is skipped and what never is. */
let dir: string
let service: GitService
const git = (...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const put = (name: string, text: string): void => writeFileSync(join(dir, name), text)
const read = (name: string): string => readFileSync(join(dir, name), 'utf8')
/** A commit on the current branch, as the release builder knows it. */
function commit(name: string, text: string, subject: string) {
  put(name, text)
  git('add', '-A')
  git('commit', '-m', subject)
  return { sha: git('rev-parse', 'HEAD'), parents: [git('rev-parse', 'HEAD~1')], subject, authorDate: '', authorName: '' }
}
const hook = (name: string, script: string): void => writeFileSync(join(dir, '.git', 'hooks', name), `#!/bin/sh\n${script}\n`, { mode: 0o755 })

beforeEach(() => {
  dir = testDir('release-git-')
  git('init', '-b', 'main')
  for (const [k, v] of [
    ['user.name', 'Test'],
    ['user.email', 'test@example.com'],
    ['commit.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
    ['core.hooksPath', '.git/hooks'],
    ['core.editor', 'true'],
  ])
    git('config', k, v)
  put('a.txt', 'one\n')
  git('add', '-A')
  git('commit', '-m', 'first')
  service = new GitService(dir)
})

/** Two branches that changed the same line: picking `work`'s commit onto `release` conflicts. */
function conflicting() {
  git('checkout', '-b', 'work')
  const c = commit('a.txt', 'work\n', 'work change')
  git('checkout', '-b', 'release', 'main')
  commit('a.txt', 'release\n', 'release change')
  return c
}

describe('a cherry-pick that failed', () => {
  it('content already there: skipped as empty, nothing left half-done', async () => {
    git('checkout', '-b', 'work')
    const c = commit('a.txt', 'two\n', 'work change')
    git('checkout', '-b', 'release', 'main')
    commit('a.txt', 'two\n', 'the same by another way')
    expect(await service.cherryPickIntegrationCommit(c)).toBe('empty')
    expect(await service.isCherryPickInProgress()).toBe(false)
  })

  it('a conflict resolved to what the branch has: continued as empty', async () => {
    const c = conflicting()
    await expect(service.cherryPickIntegrationCommit(c)).rejects.toBeInstanceOf(GitConflictError)
    put('a.txt', 'release\n')
    git('add', 'a.txt')
    expect(await service.continueCherryPick(c)).toBe('empty')
    expect(await service.isCherryPickInProgress()).toBe(false)
  })

  it('a resolved conflict refused by a hook: the resolution stays, the error is told, the next try commits it', async () => {
    const c = conflicting()
    await expect(service.cherryPickIntegrationCommit(c)).rejects.toBeInstanceOf(GitConflictError)
    put('a.txt', 'both\n')
    git('add', 'a.txt')
    hook('pre-commit', 'echo refused-by-hook >&2; exit 1')
    await expect(service.continueCherryPick(c)).rejects.toThrow(/refused-by-hook/)
    expect(read('a.txt')).toBe('both\n')
    expect(git('diff', '--cached', '--name-only')).toBe('a.txt')
    expect(await service.cherryPickHeadSha()).toBe(c.sha)
    hook('pre-commit', 'exit 0')
    expect(await service.continueCherryPick(c)).toBe('applied')
    expect(git('show', 'HEAD:a.txt')).toBe('both')
  })

  it('a pick that never started (a file in its way): the error is told, the file stays', async () => {
    git('checkout', '-b', 'work')
    const c = commit('new.txt', 'from the commit\n', 'a new file')
    git('checkout', '-b', 'release', 'main')
    put('new.txt', 'mine\n')
    await expect(service.cherryPickIntegrationCommit(c)).rejects.toThrow(/new\.txt/)
    expect(read('new.txt')).toBe('mine\n')
  })

  it("local changes in the pick's way: kept, the error told", async () => {
    git('checkout', '-b', 'work')
    const c = commit('a.txt', 'two\n', 'work change')
    git('checkout', '-b', 'release', 'main')
    put('a.txt', 'mine\n')
    await expect(service.cherryPickIntegrationCommit(c)).rejects.toThrow()
    expect(read('a.txt')).toBe('mine\n')
  })
})
