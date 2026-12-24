import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright-core'
import { loadCheck } from '../../src/main/runner/qa/loadCheck'
import { QaContext } from '../../src/main/runner/qa/qaContext'
import type { QaCheck } from '../../src/shared/qaChecks'

/** The load check in a real page (the installed Edge, headless) whose action opens the page anew. */
let browser: Browser
beforeAll(async () => void (browser = await chromium.launch({ channel: 'msedge', headless: true })), 60_000)
afterAll(() => browser?.close(), 30_000)

it('an action that reloads the page: measured to the end, its long tasks counted', async () => {
  const page = await browser.newPage()
  await page.route('http://qa.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><input type="text"><script>setTimeout(() => { const t = performance.now(); while (performance.now() - t < 120); }, 50)</script>' }))
  await page.goto('http://qa.test/')
  const checks: QaCheck[] = []
  const ctx = new QaContext(page, async (_n, fn) => fn(), checks, '', '')
  await loadCheck(ctx)(() => page.reload(), { upTo: 2, marks: [1] })
  expect(checks).toHaveLength(1)
  expect(checks[0].rows).toHaveLength(2)
  for (const row of checks[0].rows!) expect(row[4]).toMatch(/^[1-9]\d* \/ \d+$/)
  await page.close()
}, 60_000)
