import { describe, expect, it } from 'vitest'
import { ClaudeStream, resultSaid, STREAM_NO_RESULT } from '../../src/shared/agent/claudeStream'

const use = (id: string, name: string, input: unknown) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'гляну' }, { type: 'tool_use', id, name, input }] } })
const answer = (id: string, content: unknown, is_error = false) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } })
const result = JSON.stringify({ type: 'result', subtype: 'success', result: 'Итог', is_error: false, usage: { input_tokens: 1, output_tokens: 2 } })

/** A reader on a clock moved by hand. */
const reader = () => {
  let t = 0
  const s = new ClaudeStream(() => t)
  return { s, tick: (ms: number) => void (t += ms) }
}

describe('Claude Code stream: its words so far', () => {
  it('the last ones of its own (a turn stopped before its result keeps them), not a sub-agent’s', () => {
    const { s } = reader()
    const says = (text: string, parent: string | null = null) => `${JSON.stringify({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'text', text }] } })}\n`
    expect(s.said).toBe('')
    s.feed(says('Первое') + says('Второе') + says('чужое', 'toolu_1'))
    expect(s.said).toBe('Второе')
  })
})

describe('Claude Code stream: its own tools', () => {
  it('a call and its result — one step: args, size of the result (not its text), timed', () => {
    const { s, tick } = reader()
    expect(s.feed(`${use('a', 'Read', { file_path: 'C:\\p\\banner.php' })}\n`)).toEqual([])
    tick(40)
    const [t] = s.feed(`${answer('a', '<?php\nsecret=1\n')}\n`)
    expect(t).toEqual({ key: 'a', name: 'Read', args: '{"file_path":"C:\\\\p\\\\banner.php"}', result: 'готово · строк: 3', at: 0, ms: 40 })
    expect(t.result).not.toContain('secret')
  })
  it('lines split between pieces are joined; the result line kept', () => {
    const { s } = reader()
    const all = `${use('a', 'Grep', { pattern: 'video' })}\n${answer('a', [{ type: 'text', text: 'x.php' }])}\n${result}`
    const got = [...s.feed(all.slice(0, 50)), ...s.feed(all.slice(50, 140)), ...s.feed(all.slice(140)), ...s.end()]
    expect(got.map((t) => t.name)).toEqual(['Grep'])
    expect(s.result?.result).toBe('Итог')
  })
  it('our MCP tools left out — the app records them where they run', () => {
    const { s } = reader()
    expect(s.feed(`${use('m', 'mcp__qvarch__page_eval', {})}\n${answer('m', 'ok')}\n`)).toEqual([])
  })
  it('a failed call keeps its words; one never answered ends as cut', () => {
    const { s, tick } = reader()
    const [bad] = s.feed(`${use('a', 'Read', {})}\n${answer('a', 'File does not exist', true)}\n${use('b', 'Glob', { pattern: '*.php' })}\n`)
    expect(bad).toMatchObject({ failed: true, result: 'File does not exist' })
    tick(10)
    expect(s.end()).toEqual([{ key: 'b', name: 'Glob', args: '{"pattern":"*.php"}', result: STREAM_NO_RESULT, failed: true, at: 0, ms: 10 }])
  })
  it('not JSON (a warning printed) — skipped', () => {
    const { s } = reader()
    expect(s.feed('warning: something\n{broken\n')).toEqual([])
    expect(s.result).toBeUndefined()
  })
  it('an empty success said so', () => {
    expect(resultSaid('', false)).toBe('готово · пусто')
    expect(resultSaid('  ', true)).toBe('ошибка')
  })
})
