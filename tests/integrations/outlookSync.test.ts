import { expect, it, vi } from 'vitest'
import { Outlook } from '../../src/main/outlook'
import { testDir } from '../testTemp'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false }, shell: {}, app: {} }))

it('asked again while a sync goes on: the answer comes when that one is done, not at once', async () => {
  const outlook = new Outlook(testDir('outlook-'), () => ({ source: 'graph', syncMin: 10, meetings: true, presence: false }), () => undefined, () => undefined, () => undefined)
  const inner = outlook as unknown as { secrets: { refreshToken?: string }; graphEvents: () => Promise<unknown[]>; loadAccount: () => Promise<void> }
  const answers: Array<(list: unknown[]) => void> = []
  inner.secrets = { refreshToken: 'x' }
  inner.graphEvents = () => new Promise((ok) => answers.push(ok))
  inner.loadAccount = async () => undefined
  const first = outlook.sync()
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  const synced: Array<number | undefined> = []
  const second = outlook.sync().then(() => synced.push(outlook.state().syncedAt))
  await new Promise((ok) => setTimeout(ok, 20))
  expect(synced).toEqual([])
  answers[0]([])
  await Promise.all([first, second])
  expect(synced[0]).toBeTypeOf('number')
  expect(answers).toHaveLength(1)
})
