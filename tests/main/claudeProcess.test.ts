import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { testDir } from '../testTemp'

/** What stands for Claude Code: a script of the test run by Node (never the real one). */
const fake = vi.hoisted(() => ({ command: '' }))
vi.mock('../../src/main/agent/claudePath', () => ({
  CLAUDE_MISSING: 'нет',
  findClaude: async () => ({ file: 'claude', env: process.env }),
  commandOf: () => fake.command,
  viaShell: () => true,
}))
vi.mock('../../src/main/agent/claudeFlags', () => ({ claudeFlags: async () => new Set() }))
import { ClaudePlainSession, claudeCodeTurn } from '../../src/main/agent/claudeCode'

const runs = (name: string, code: string) => {
  const file = join(testDir('claude-'), `${name}.cjs`)
  writeFileSync(file, code)
  fake.command = `"${process.execPath}" "${file}"`
}

describe('a turn by Claude Code: its process', () => {
  it('ended before it read a long prompt: the turn fails with its words, the app goes on', { timeout: 20_000 }, async () => {
    runs('exits', "process.stderr.write('не вошли в аккаунт'); process.exitCode = 1; process.stdin.destroy()")
    await expect(claudeCodeTurn({ system: 's', prompt: 'x'.repeat(5_000_000), signal: new AbortController().signal })).rejects.toThrow('не вошли в аккаунт')
  })
  it('stopped: what it had said stays; half a summary is none', { timeout: 30_000 }, async () => {
    runs('talks', `console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Нашёл начало' }] } })); console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: '1', name: 'Read', input: {} }] } })); console.log(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: '1', content: 'x' }] } })); setInterval(() => undefined, 1000)`)
    const ac = new AbortController()
    // (its tool seen: its words before it were read)
    expect(await claudeCodeTurn({ system: 's', prompt: 'p', signal: ac.signal, onTool: () => ac.abort() })).toEqual({ text: 'Нашёл начало' })
    await expect(new ClaudePlainSession({ system: 's', prompt: 'p' }).step(AbortSignal.timeout(1500))).rejects.toThrow('Остановлено')
  })
})
