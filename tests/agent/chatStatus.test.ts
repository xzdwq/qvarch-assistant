import { describe, expect, it } from 'vitest'
import { chatStatusOf, statusCounts } from '../../src/shared/agent/chatStatus'

const facts = { approvals: 0, harnessWaits: false, working: false, unread: 0 }

describe('chatStatusOf', () => {
  it('the person needed outweighs the work and the news', () => {
    expect(chatStatusOf({ ...facts, approvals: 1, working: true, unread: 3 })).toBe('waiting')
    expect(chatStatusOf({ ...facts, harnessWaits: true })).toBe('waiting')
  })
  it('an agent at work outweighs the news', () => {
    expect(chatStatusOf({ ...facts, working: true, unread: 2 })).toBe('working')
  })
  it('news, then nothing', () => {
    expect(chatStatusOf({ ...facts, unread: 1 })).toBe('unread')
    expect(chatStatusOf(facts)).toBe('idle')
  })
})

describe('statusCounts', () => {
  it('counts each status', () => {
    expect(statusCounts(['waiting', 'working', 'working', 'idle'])).toEqual({ waiting: 1, working: 2, unread: 0, idle: 1 })
  })
})
