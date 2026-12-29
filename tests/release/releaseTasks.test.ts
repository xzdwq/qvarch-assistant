import { describe, expect, it } from 'vitest'
import { branchesToTick, hasBareTaskNumber, matchTaskBranches, taskKeyPattern, taskState, taskTickInfo } from '../../src/shared/releaseTasks'

const b = (name: string, isRemote = false) => ({ ref: isRemote ? `origin/${name}` : name, name, isRemote })

describe('a task key in a branch name', () => {
  it('any prefix, any case, "-", "_" or nothing inside the key', () => {
    for (const name of ['feature/ABC-12', 'fix/ABC-12-text', 'hotfix/x/abc_12', 'ABC12', 'some-ABC-12']) expect(taskKeyPattern('ABC-12').test(name), name).toBe(true)
  })
  it('not a longer number, not another project', () => {
    for (const name of ['fix/ABC-123', 'fix/XABC-12', 'fix/XYZ-12', 'fix/12']) expect(taskKeyPattern('ABC-12').test(name), name).toBe(false)
  })
  it('the bare number — only after the last "/" and not a part of something else', () => {
    for (const name of ['fix/12', 'fix/12-text', 'fix/bug_12', '12']) expect(hasBareTaskNumber(name, 'ABC-12'), name).toBe(true)
    for (const name of ['12/text', 'fix/123', 'fix/XYZ-12', 'fix/v1.12', 'fix/12.1', 'fix/2024-12']) expect(hasBareTaskNumber(name, 'ABC-12'), name).toBe(false)
  })
})

describe('the branches of a release', () => {
  it('a fix/ branch is found as well as a feature/ one; the number is only offered', () => {
    const matches = matchTaskBranches([b('feature/ABC-1'), b('fix/ABC-2'), b('fix/3')], ['ABC-1', 'ABC-2', 'ABC-3', 'ABC-4'])
    expect(matches.map((m) => m.branches.map((x) => [x.name, x.exact]))).toEqual([[['feature/ABC-1', true]], [['fix/ABC-2', true]], [['fix/3', false]], []])
    expect(branchesToTick(matches).map((x) => x.name)).toEqual(['feature/ABC-1', 'fix/ABC-2'])
    expect(taskTickInfo(matches)).toBe('задач 4 · с веткой 2 · проверить 1 · без ветки 1')
    expect(taskTickInfo(matches.slice(0, 2))).toBe('задач 2 · с веткой 2')
  })
  it('the number is not looked for when the key matched, nor in branches that hold no tasks', () => {
    expect(matchTaskBranches([b('fix/ABC-3'), b('fix/3')], ['ABC-3'])[0].branches.map((x) => x.name)).toEqual(['fix/ABC-3'])
    expect(matchTaskBranches([b('release/3')], ['ABC-3'], (name) => !name.startsWith('release/'))[0].branches).toEqual([])
  })
  it('one branch of two tasks is ticked once; of a local and a server one — the server one', () => {
    const matches = matchTaskBranches([b('fix/ABC-1_ABC-2'), b('fix/ABC-1_ABC-2', true)], ['ABC-1', 'ABC-2'])
    expect(branchesToTick(matches).map((x) => x.ref)).toEqual(['origin/fix/ABC-1_ABC-2'])
  })
  it('the state of a task follows the selection', () => {
    const [m] = matchTaskBranches([b('fix/ABC-1')], ['ABC-1'])
    expect(taskState(m, new Set())).toBe('check')
    expect(taskState(m, new Set(['fix/ABC-1']))).toBe('ready')
    expect(taskState({ key: 'ABC-9', branches: [] }, new Set())).toBe('none')
  })
})
