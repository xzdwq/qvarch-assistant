import { describe, expect, it } from 'vitest'
import { RoomJobs, type RoomJob } from '../../src/shared/agent/harness/roomJobs'

/** Jobs ended by hand: what was started, what the runs heard. */
function rig() {
  const started: Array<{ next: string; job: RoomJob; end: (e: string) => void; fail: () => void }> = []
  const heard: string[] = []
  let busy: string[] = []
  const jobs = new RoomJobs<string, string>({
    start: (_room, next, job) => new Promise((end, no) => void started.push({ next, job, end, fail: () => no(new Error('x')) })),
    ended: (_room, e) => void heard.push(e),
    changed: (rooms) => void (busy = rooms),
  })
  const settle = () => new Promise((r) => setTimeout(r, 0))
  return { jobs, started, heard, busy: () => busy, settle }
}

describe('the harness’s work by rooms', () => {
  it('one at a time in a room; its end is heard', async () => {
    const r = rig()
    r.jobs.run('a', 'plan')
    r.jobs.run('a', 'second')
    r.jobs.run('b', 'other')
    expect(r.started.map((s) => s.next)).toEqual(['plan', 'other'])
    expect(r.busy()).toEqual(['a', 'b'])
    r.started[0].end('done')
    await r.settle()
    expect(r.heard).toEqual(['done'])
    expect(r.busy()).toEqual(['b'])
  })
  it('stopped and started anew: the old one’s end is ignored, the new one starts after it', async () => {
    const r = rig()
    r.jobs.run('a', 'old')
    r.jobs.drop('a')
    expect(r.started[0].job.stale).toBe(true)
    r.jobs.run('a', 'new')
    expect(r.started).toHaveLength(1)
    r.started[0].end('old turn')
    await r.settle()
    expect(r.heard).toEqual([])
    expect(r.started.map((s) => s.next)).toEqual(['old', 'new'])
    expect(r.started[1].job.stale).toBe(false)
    r.started[1].end('new turn')
    await r.settle()
    expect(r.heard).toEqual(['new turn'])
    expect(r.busy()).toEqual([])
  })
  it('stopped again before the new one began: nothing starts', async () => {
    const r = rig()
    r.jobs.run('a', 'old')
    r.jobs.drop('a')
    r.jobs.run('a', 'new')
    r.jobs.drop('a')
    r.started[0].fail()
    await r.settle()
    expect(r.started).toHaveLength(1)
    expect(r.busy()).toEqual([])
  })
})
