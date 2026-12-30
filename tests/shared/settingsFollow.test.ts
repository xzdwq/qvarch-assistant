import { describe, expect, it } from 'vitest'
import { changedOnly, followed } from '../../src/shared/settingsFollow'

describe('a settings form open while the settings change elsewhere', () => {
  const was = { theme: { scheme: 'light', radius: 4 }, days: [1, 2], name: 'а' }
  it('what the person has not touched follows; what they have stays', () => {
    const mine = { theme: { scheme: 'light', radius: 9 }, days: [1, 2], name: 'набрано' }
    const now = { theme: { scheme: 'dark', radius: 6 }, days: [1], name: 'б' }
    expect(followed(mine, was, now)).toEqual({ theme: { scheme: 'dark', radius: 9 }, days: [1], name: 'набрано' })
  })
  it('a list changed by the person is theirs as a whole', () => {
    expect(followed({ ...was, days: [1, 2, 3] }, was, { ...was, days: [5] }).days).toEqual([1, 2, 3])
  })
  it('only what differs is written', () => {
    expect(changedOnly({ theme: { scheme: 'dark', radius: 4 }, days: [1, 2], name: 'а' }, was)).toEqual({ theme: { scheme: 'dark' } })
    expect(changedOnly({ days: [2] }, was)).toEqual({ days: [2] })
    expect(changedOnly({ ...was }, was)).toEqual({})
  })
  it('a value taken away is written as taken away', () => {
    const patch = changedOnly({ jira: { site: undefined as string | undefined } }, { jira: { site: 'https://example.com' } })
    expect(patch.jira && 'site' in patch.jira).toBe(true)
  })
})
