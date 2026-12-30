import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { HttpClient } from '../../src/main/http'
import { Jira } from '../../src/main/jira/jira'
import { Store } from '../../src/main/store'
import { emptyHttpDoc } from '../../src/shared/http'
import { testDir } from '../testTemp'

const el = vi.hoisted(() => ({ data: '' }))
vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() }, shell: {}, app: { getPath: () => el.data } }))

const stores: Store[] = []
afterEach(() => {
  for (const s of stores.splice(0)) s.close()
})

/** What the app-wide search listens to: a change of tasks, of Jira's list, of the requests. */
it('the store tells of a task saved', () => {
  el.data = testDir('hooks-store-')
  const s = new Store()
  stores.push(s)
  let told = 0
  s.onTasks(() => told++)
  s.putTask({ id: 't', title: 'Проверить', status: 'todo', created: 1 })
  expect(told).toBe(1)
})

it('Jira gives its tasks with their parents, each once, and tells when they change', () => {
  const root = testDir('hooks-jira-')
  writeFileSync(join(root, 'jira.json'), JSON.stringify({ cloudId: 'site', issues: [{ key: 'ABC-2' }, { key: 'ABC-1' }], parents: [{ key: 'ABC-1' }, { key: 'ABC-0' }] }))
  const jira = new Jira(root, () => ({ projects: ['ABC'] }), () => undefined)
  expect(jira.all().map((i) => i.key)).toEqual(['ABC-2', 'ABC-1', 'ABC-0'])
  let told = 0
  jira.onIssues(() => told++)
  jira.logout()
  expect(told).toBe(1)
  expect(jira.all()).toEqual([])
})

it('the HTTP section tells of a collection saved', () => {
  const http = new HttpClient(testDir('hooks-http-'))
  let told = 0
  http.onSaved(() => told++)
  http.save(emptyHttpDoc())
  expect(told).toBe(1)
})
