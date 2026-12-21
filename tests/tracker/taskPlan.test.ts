import { describe, expect, it } from 'vitest'
import { planSpan, planTaskBlocks } from '../../src/shared/tracker/taskPlan'

const H = 3_600_000
const M = 60_000
const day = new Date(2026, 11, 21).getTime()
const at = (h: number, m = 0) => day + h * H + m * M
const work: [number, number] = [at(9), at(18)]
const lunch: [number, number] = [at(13), at(14)]

describe('planSpan', () => {
  it('today starts now on a 5-minute step, within the working hours', () => {
    expect(planSpan(day, { work }, at(11, 2))).toEqual({ from: at(11, 5), to: at(18) })
    expect(planSpan(day, { work }, at(7))).toEqual({ from: at(9), to: at(18) })
  })
  it('a day off takes the usual hours', () => {
    expect(planSpan(day, {}, 0)).toEqual({ from: at(9), to: at(18) })
  })
})

describe('planTaskBlocks', () => {
  const span = { from: at(11, 5), to: at(18) }
  it('each task gets the next free piece, the busy time and the lunch kept', () => {
    const entries = [{ start: at(11, 30), end: at(12) }]
    const p = planTaskBlocks(entries, ['A-1', 'A-2', 'A-3'], span, lunch, 60)
    expect(p.placed).toEqual([
      { key: 'A-1', start: at(11, 5), end: at(11, 30) },
      { key: 'A-2', start: at(12), end: at(13) },
      { key: 'A-3', start: at(14), end: at(15) },
    ])
    expect(p.noTime).toEqual([])
  })
  it('a task already on the day, or named twice, gets no second block', () => {
    const p = planTaskBlocks([{ start: at(9), end: at(10), task: { key: 'A-1', summary: '' } }], ['A-1', 'A-2', 'A-2'], span, undefined)
    expect(p.placed.map((x) => x.key)).toEqual(['A-2'])
  })
  it('no time left — said apart', () => {
    const p = planTaskBlocks([], ['A-1'], { from: at(18, 30), to: at(18) }, undefined)
    expect(p).toEqual({ placed: [], noTime: ['A-1'] })
  })
})
