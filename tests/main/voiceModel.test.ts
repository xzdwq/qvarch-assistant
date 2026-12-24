import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { Voice } from '../../src/main/voice'
import { testDir } from '../testTemp'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '' } }))
afterEach(() => vi.unstubAllGlobals())

it('a model that cannot be written: the download fails with the error and may be started again', async () => {
  const root = testDir('voice-')
  // (a folder where the file should be — as refused as on a full disk)
  mkdirSync(join(root, 'models', 'ggml-small.bin.part'), { recursive: true })
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(1_000_000)))
  const voice = new Voice(root, () => 'small', () => undefined)
  await expect(voice.downloadModel('small')).rejects.toThrow()
  expect(voice.state().downloading).toBeUndefined()
  await expect(voice.downloadModel('small')).rejects.not.toThrow(/Уже скачивается/)
}, 5_000)
