import { describe, expect, it } from 'vitest'
import { meetingNow } from '../../src/shared/tracker/meetingTime'
import { MINUTE } from '../../src/shared/timeline'

const T = 1_800_000_000_000
const at = (min: number) => T + min * MINUTE

describe('meetingNow', () => {
  it('tells how much of the plan is left while inside it', () => {
    expect(meetingNow([{ id: 'm', start: at(0), end: at(60) }], [], at(40))).toEqual({ id: 'm', left: 20 * MINUTE })
  })
  it('takes the one ending first when several go at once', () => {
    const plans = [
      { id: 'long', start: at(0), end: at(120) },
      { id: 'short', start: at(30), end: at(50) },
    ]
    expect(meetingNow(plans, [], at(40))).toEqual({ id: 'short', left: 10 * MINUTE })
  })
  it('tells the overrun while a call that was on in the meeting still goes', () => {
    const calls = [{ start: at(-2), end: at(70) }]
    expect(meetingNow([{ id: 'm', start: at(0), end: at(60) }], calls, at(70))).toEqual({ id: 'm', over: 10 * MINUTE })
  })
  it('says nothing past the plan with no call, or with a call long over', () => {
    const plan = [{ id: 'm', start: at(0), end: at(60) }]
    expect(meetingNow(plan, [], at(70))).toBeUndefined()
    expect(meetingNow(plan, [{ start: at(0), end: at(61) }], at(70))).toBeUndefined()
  })
  it('does not count a call that began only after the planned end', () => {
    expect(meetingNow([{ id: 'm', start: at(0), end: at(60) }], [{ start: at(62), end: at(70) }], at(70))).toBeUndefined()
  })
  it('a meeting going now wins over an earlier one running over', () => {
    const plans = [
      { id: 'a', start: at(0), end: at(60) },
      { id: 'b', start: at(60), end: at(90) },
    ]
    expect(meetingNow(plans, [{ start: at(0), end: at(70) }], at(70))).toEqual({ id: 'b', left: 20 * MINUTE })
  })
  it('skips blocks with no plan of their own: a recording, the block of a call', () => {
    const plans = [
      { id: 'rec', start: at(0), end: at(70), recording: true as const },
      { id: 'call', start: at(0), end: at(70) },
    ]
    expect(meetingNow(plans, [{ start: at(0), end: at(70), entryId: 'call' }], at(65))).toBeUndefined()
  })
})
