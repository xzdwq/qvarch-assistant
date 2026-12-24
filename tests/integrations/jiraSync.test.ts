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
