import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOOK_MARK } from '../../src/shared/ssh/remoteShell'
import { ShellPromptState } from '../../src/shared/ssh/shellPrompt'
import { CwdHook } from '../../src/main/ssh/cwdHook'

const PROMPT = 'user@srv:~$ '

describe('an empty prompt told from the output and the typing', () => {
  const after = (...steps: Array<['out' | 'in', string]>) => {
    const s = new ShellPromptState()
    for (const [who, d] of steps) who === 'out' ? s.printed(d) : s.typed(d)
    return s.free()
  }
  it('a prompt — yes; nothing printed, a line ended, a question — no', () => {
    expect(after(['out', `Welcome\r\n\x1b[32m${PROMPT}\x1b[0m`])).toBe(true)
    expect(after()).toBe(false)
    expect(after(['out', 'Welcome\r\n'])).toBe(false)
    expect(after(['out', 'Current password: '])).toBe(false)
    expect(after(['out', 'Update now? [Y/n] '])).toBe(false)
  })
  it('typed on — no, until Enter and the same prompt again', () => {
    expect(after(['out', PROMPT], ['in', 'l'], ['out', 'l'])).toBe(false)
    expect(after(['out', PROMPT], ['in', 'ls\r'], ['out', `ls\r\na b\r\n${PROMPT}`])).toBe(true)
    expect(after(['out', PROMPT], ['in', 'sudo x\r'], ['out', 'sudo x\r\n[sudo] password for user: '])).toBe(false)
  })
  it('a question answered — the first line that asks nothing', () => {
    expect(after(['out', 'New password: '], ['in', 'secret\r'], ['out', `\r\nDone\r\n${PROMPT}`])).toBe(true)
  })
  it('what the terminal answers by itself is not typing', () => {
    expect(after(['out', PROMPT], ['in', '\x1b[?1;2c'], ['in', '\x1b[1;1R'])).toBe(true)
  })
})

describe('the folder hook in a fresh shell', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  function shell() {
    const sent: string[] = []
    let shown = ''
    const hook = new CwdHook((d) => sent.push(d), (d) => (shown += d), true)
    return { hook, sent, shown: () => shown }
  }
  it('typed in at the first prompt, its echo not shown', () => {
    const s = shell()
    s.hook.feed(PROMPT)
    vi.advanceTimersByTime(400)
    expect(s.sent).toHaveLength(1)
    s.hook.feed(`the echo${HOOK_MARK}${PROMPT}`)
    expect(s.shown()).not.toContain('the echo')
    expect(s.shown().endsWith(PROMPT)).toBe(true)
  })
  it('never into a password question, never without any output', () => {
    const s = shell()
    vi.advanceTimersByTime(10_000)
    expect(s.sent).toEqual([])
    s.hook.feed('Current password: ')
    vi.advanceTimersByTime(10_000)
    expect(s.sent).toEqual([])
  })
  it('never over what is being typed: waits for the next prompt', () => {
    const s = shell()
    s.hook.feed(PROMPT)
    s.hook.typed('ls')
    vi.advanceTimersByTime(10_000)
    expect(s.sent).toEqual([])
    s.hook.typed('\r')
    s.hook.feed(`ls\r\nfile\r\n${PROMPT}`)
    vi.advanceTimersByTime(400)
    expect(s.sent).toHaveLength(1)
  })
})
