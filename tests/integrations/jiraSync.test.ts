import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { Jira } from '../../src/main/jira/jira'
import { testDir } from '../testTemp'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false }, shell: {}, app: {} }))

it('signed out while a sync goes on: its tasks do not come back', async () => {
  const root = testDir('jira-')
  writeFileSync(join(root, 'jira.json'), JSON.stringify({ cloudId: 'site', issues: [] }))
  const jira = new Jira(root, () => ({ projects: ['ABC'], syncMin: 10 }), () => undefined)
  const inner = jira as unknown as { api: { fields: () => Promise<unknown[]>; search: () => Promise<unknown[]> }; auth: { forgetTokens: () => void } }
  let answer!: (list: unknown[]) => void
  inner.api.fields = async () => []
  inner.api.search = () => new Promise((ok) => (answer = ok))
  inner.auth.forgetTokens = () => undefined
  const sync = jira.sync()
  await vi.waitFor(() => expect(answer).toBeTypeOf('function'))
  jira.logout()
  answer([{ key: 'ABC-1', summary: 'Задача', project: 'ABC' }])
  await sync
  expect(jira.state()).toMatchObject({ issues: [], syncing: false, error: undefined })
  expect(jira.state().syncedAt).toBeUndefined()
})

it('asked again while a sync goes on: the answer comes when that one is done, not at once', async () => {
  const root = testDir('jira-')
  writeFileSync(join(root, 'jira.json'), JSON.stringify({ cloudId: 'site', issues: [] }))
  const jira = new Jira(root, () => ({ projects: ['ABC'], syncMin: 10 }), () => undefined)
  const inner = jira as unknown as { api: { fields: () => Promise<unknown[]>; search: () => Promise<unknown[]> } }
  const answers: Array<(list: unknown[]) => void> = []
  inner.api.fields = async () => []
  inner.api.search = () => new Promise((ok) => answers.push(ok))
  const first = jira.sync()
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  const synced: Array<number | undefined> = []
  const second = jira.sync().then(() => synced.push(jira.state().syncedAt))
  await new Promise((ok) => setTimeout(ok, 20))
  expect(synced).toEqual([])
  answers[0]([])
  await Promise.all([first, second])
  expect(synced[0]).toBeTypeOf('number')
  expect(answers).toHaveLength(1)
})
