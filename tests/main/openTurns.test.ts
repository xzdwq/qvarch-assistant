import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OpenTurns } from '../../src/main/agent/openTurns'
import { leftOverText } from '../../src/shared/agent/openTurn'

let dir = ''
const file = () => join(dir, 'agent-open-turns.json')
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'qa-open-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('the open turns', () => {
  it('a turn not ended is left over for the next start, with its last step; once', () => {
    const a = new OpenTurns(file())
    a.begin({ turn: 't1', room: 'r1', agentName: 'ИИ', at: 1 })
    a.step('t1', 'browser_go')
    a.step('t1', 'page_click')
    const b = new OpenTurns(file())
    expect(b.leftOver()).toEqual([{ turn: 't1', room: 'r1', agentName: 'ИИ', at: 1, tool: 'page_click' }])
    expect(b.leftOver()).toEqual([])
    expect(new OpenTurns(file()).leftOver()).toEqual([])
  })
  it('an ended turn is not left over; this run’s own turns are not either', () => {
    const a = new OpenTurns(file())
    a.begin({ turn: 't1', room: 'r1', agentName: 'ИИ', at: 1 })
    a.end('t1')
    a.begin({ turn: 't2', room: 'r1', agentName: 'ИИ', at: 2 })
    expect(a.leftOver()).toEqual([])
    expect(new OpenTurns(file()).leftOver().map((t) => t.turn)).toEqual(['t2'])
  })
  it('the app closing: turns stopped by it stay left over (their end is not written)', () => {
    const a = new OpenTurns(file())
    a.begin({ turn: 't1', room: 'r1', agentName: 'ИИ', at: 1 })
    a.close()
    a.end('t1')
    expect(new OpenTurns(file()).leftOver().map((t) => t.turn)).toEqual(['t1'])
  })
  it('the same step again is not rewritten; a new one is on disk before its tool runs', () => {
    const a = new OpenTurns(file())
    a.begin({ turn: 't1', room: 'r1', agentName: 'ИИ', at: 1 })
    a.step('t1', 'page_text')
    writeFileSync(file(), JSON.stringify({ turns: [] }))
    a.step('t1', 'page_text')
    expect(new OpenTurns(file()).leftOver()).toEqual([])
    a.step('t1', 'page_click')
    expect(new OpenTurns(file()).leftOver().map((t) => t.tool)).toEqual(['page_click'])
  })
  it('a broken file — nothing, no failure', () => {
    writeFileSync(file(), '{oops')
    expect(new OpenTurns(file()).leftOver()).toEqual([])
    writeFileSync(file(), JSON.stringify({ turns: [{ turn: 1 }, null, { turn: 't', room: 'r', agentName: 'A', at: 5 }] }))
    expect(new OpenTurns(file()).leftOver()).toEqual([{ turn: 't', room: 'r', agentName: 'A', at: 5 }])
  })
  it('what the room is told', () => {
    expect(leftOverText({ turn: 't', room: 'r', agentName: 'A', at: 0, tool: 'page_click' })).toBe('Ход прерван перезапуском приложения на шаге: page_click. Повторите просьбу, если нужно.')
    expect(leftOverText({ turn: 't', room: 'r', agentName: 'A', at: 0 })).toBe('Ход прерван перезапуском приложения. Повторите просьбу, если нужно.')
  })
})
