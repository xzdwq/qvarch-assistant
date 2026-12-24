import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiMapStore } from '../../src/main/apiMap'
import { CheckWatch } from '../../src/main/check'

const dir = mkdtempSync(join(tmpdir(), 'check-watch-'))
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

describe('«Проверка» beside the API map', () => {
  it('the map failing on a call does not cost the finding', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const add = vi.fn(() => {
      throw new Error('broken map')
    })
    const w = new CheckWatch(dir, () => {}, { add, wants: () => false } as unknown as ApiMapStore)
    w.setSettings({ on: true, off: [] })
    const page = 'https://app.example.com/list'
    const flight = () => ({ method: 'GET', url: 'https://app.example.com/api/items', type: 'XHR', start: Date.now() })
    w.started('t', page, '1', flight())
    w.answered('t', '1', 500)
    await w.finished('t', page, '1', undefined, async () => ({}))
    w.started('t', page, '2', flight())
    await w.finished('t', page, '2', 'net::ERR_CONNECTION_RESET', async () => ({}))
    expect(add).toHaveBeenCalledTimes(2)
    expect(w.problems().map((p) => p.kind).sort()).toEqual(['http5xx', 'netfail'])
  })
})
