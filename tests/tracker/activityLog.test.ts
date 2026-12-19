import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ActivityLog } from '../../src/main/tracker/activityLog'
import type { LoggedSource } from '../../src/shared/tracker/activity'

const at = (h: number, m = 0, d = 19) => new Date(2026, 11, d, h, m).getTime()
let dir = ''
let log: ActivityLog | undefined
function open(off: LoggedSource[] = []) {
  dir = mkdtempSync(join(tmpdir(), 'qa-activity-'))
  log = new ActivityLog(join(dir, 'activity.db'), (s) => !off.includes(s))
  return log
}
afterEach(() => {
  log?.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('the day log', () => {
  it('a day gives its events in time order, not the next day', () => {
    const l = open()
    l.add('terminal', 'npm test', 'C:/w', at(10))
    l.add('agent', 'ИИ: вопрос', undefined, at(9))
    l.add('terminal', 'git pull', 'C:/w', at(0, 30, 20))
    expect(l.day('2026-12-19').map((e) => e.title)).toEqual(['ИИ: вопрос', 'npm test'])
    expect(l.day('2026-12-19')[1]).toEqual({ at: at(10), source: 'terminal', title: 'npm test', ref: 'C:/w' })
  })
  it('a source switched off is not written', () => {
    const l = open(['terminal'])
    l.add('terminal', 'secret-cmd', undefined, at(10))
    l.add('note', 'Заметка', 'a.md', at(10))
    expect(l.day('2026-12-19').map((e) => e.source)).toEqual(['note'])
  })
  it('the same note within 5 minutes — once; later — again; another note — at once', () => {
    const l = open()
    l.add('note', 'A', 'a.md', at(10, 0))
    l.add('note', 'A', 'a.md', at(10, 4))
    l.add('note', 'B', 'b.md', at(10, 4))
    l.add('note', 'A', 'a.md', at(10, 6))
    expect(l.day('2026-12-19').map((e) => e.title)).toEqual(['A', 'B', 'A'])
  })
  it('older than 30 days pruned', () => {
    const l = open()
    l.add('agent', 'old', undefined, at(9, 0, 1))
    l.add('agent', 'new', undefined, at(9, 0, 19))
    // now — Jan 8: Dec 1 is 38 days old, Dec 19 — 20
    l.prune(at(12, 0, 19) + 20 * 864e5)
    expect(l.day('2026-12-01')).toEqual([])
    expect(l.day('2026-12-19')).toHaveLength(1)
  })
})
