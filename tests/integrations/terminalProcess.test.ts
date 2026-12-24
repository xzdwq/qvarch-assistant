import type { IPty } from '@lydell/node-pty'
import { describe, expect, it, vi } from 'vitest'
import { ptyProcess } from '../../src/main/terminal/termProcess'
import { variableValues, renderPreset } from '../../src/main/terminal/presetVariables'
import { ShellOutputs } from '../../src/main/terminal/shellOutputs'

/** A pseudo-console of node-pty's shape; `inner` — its private parts (another version may have none). */
function fakePty(inner: object) {
  const exits: Array<(e: { exitCode: number }) => void> = []
  const kill = vi.fn()
  const p = { onExit: (cb: (e: { exitCode: number }) => void) => exits.push(cb), kill, ...inner } as unknown as IPty
  return { p, kill, end: (exitCode: number) => exits.forEach((f) => f({ exitCode })) }
}

describe('a local shell that ended by itself', () => {
  it('its thread and its console’s pipe are let go once; its tab closed later — nothing more', () => {
    const destroy = vi.fn()
    const { p, kill, end } = fakePty({ _agent: { inSocket: { destroy } } })
    const t = ptyProcess(p)
    const code = vi.fn()
    t.onExit(code)
    expect(kill).not.toHaveBeenCalled()
    end(3)
    t.kill()
    expect(code).toHaveBeenCalledWith(3)
    expect(kill).toHaveBeenCalledTimes(1)
    expect(destroy).toHaveBeenCalledTimes(1)
  })
  it('a node-pty without that pipe, or one that refuses: the end is still told', () => {
    for (const inner of [{}, { _agent: {} }, { _agent: { inSocket: { destroy: () => { throw new Error('gone') } } } }]) {
      const { p, end } = fakePty(inner)
      const code = vi.fn()
      ptyProcess(p).onExit(code)
      end(0)
      expect(code).toHaveBeenCalledWith(0)
    }
  })
})

describe('the outputs of sh(…)', () => {
  const vars = [{ id: '1', name: 'head', value: "sh('git log')", js: true }]
  const at = (branch: string) => ({ cwd: 'C:\\', info: { cwd: 'C:\\', branch }, vars, shell: 'pwsh' })
  it('the values shown reuse one of a moment ago; another branch, a preset run, time gone — a new one', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      let n = 0
      const run = vi.fn(() => `out ${++n}`)
      const outputs = new ShellOutputs(run)
      expect(variableValues({ ...at('a'), outputs }).head.value).toBe('out 1')
      expect(variableValues({ ...at('a'), outputs }).head.value).toBe('out 1')
      expect(variableValues({ ...at('b'), outputs }).head.value).toBe('out 2')
      expect(renderPreset({ ...at('b'), outputs }, '{{ head }}', {}).text).toBe('out 3')
      vi.setSystemTime(Date.now() + 6000)
      expect(variableValues({ ...at('b'), outputs }).head.value).toBe('out 4')
    } finally {
      vi.useRealTimers()
    }
  })
  it('a failure is kept too (one that timed out waited the longest)', () => {
    const run = vi.fn(() => {
      throw new Error('timed out\nmore')
    })
    const outputs = new ShellOutputs(run)
    for (let i = 0; i < 2; i++) expect(variableValues({ ...at('a'), outputs }).head.error).toBe('sh(git log): timed out')
    expect(run).toHaveBeenCalledTimes(1)
  })
})
