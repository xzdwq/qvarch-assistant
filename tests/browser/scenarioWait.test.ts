import { describe, expect, it } from 'vitest'
import { waitLine } from '../../src/main/browser/scenarioWait'

const FROM = 'https://site.test/orders?page=1'
/** Whether the line's wait is satisfied at an address (the ones written as a function of the URL). */
const holds = (line: string, url: string) => (new Function('url', `return (${/waitForURL\((.*)\)$/.exec(line)![1]})(url)`) as (u: URL) => boolean)(new URL(url))

describe("a scenario's wait for the address gone to", () => {
  it('another path — by the path', () => {
    expect(waitLine(FROM, 'https://site.test/items/5')).toBe("await page.waitForURL('**/items/5**')")
  })
  it("the site's root: not a pattern every address fits", () => {
    const line = waitLine(FROM, 'https://site.test/')!
    expect(holds(line, 'https://site.test/')).toBe(true)
    expect(holds(line, FROM)).toBe(false)
  })
  it('another site with the same path; the parameters gone', () => {
    const other = waitLine('https://a.test/', 'https://b.test/')!
    expect([holds(other, 'https://b.test/'), holds(other, 'https://a.test/')]).toEqual([true, false])
    const bare = waitLine(FROM, 'https://site.test/orders')!
    expect([holds(bare, 'https://site.test/orders'), holds(bare, FROM)]).toEqual([true, false])
  })
  it('the same path with other parameters — by them', () => {
    const line = waitLine(FROM, 'https://site.test/orders?page=2#a')!
    expect([holds(line, 'https://site.test/orders?page=2#a'), holds(line, FROM)]).toEqual([true, false])
  })
  it('the same address, not an address — no wait; a quote kept inside the string', () => {
    expect(waitLine(FROM, FROM)).toBeUndefined()
    expect(waitLine('', FROM)).toBeUndefined()
    expect(waitLine(FROM, "https://site.test/a'b")).toBe("await page.waitForURL('**/a\\'b**')")
  })
})
