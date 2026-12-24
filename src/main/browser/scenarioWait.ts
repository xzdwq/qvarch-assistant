/** A scenario's line for a page gone to another address after an action: it waits for that address, whatever it is. */

/** A JS string literal in single quotes (an address in a scenario's line). */
export const quoted = (x: string) => x.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

/** The wait for `url` after the page was at `prev`; the same address, or not an address — none. */
export function waitLine(prev: string, url: string): string | undefined {
  let u: URL
  let p: URL
  try {
    u = new URL(url)
    p = new URL(prev)
  } catch {
    return undefined
  }
  if (u.href === p.href) return undefined
  const tail = u.search + u.hash
  // the path changed — waited for by it
  if (u.pathname !== p.pathname && u.pathname !== '/') return `await page.waitForURL('**${quoted(u.pathname)}**')`
  // the same path (or the site's root), with parameters — by all of it
  if (tail) return `await page.waitForURL((url) => url.href.includes('${quoted(u.pathname + tail)}'))`
  // the site's root («/» is in every address), or the parameters gone: told by what has changed
  const told = [
    u.origin !== p.origin ? `url.origin === '${quoted(u.origin)}'` : '',
    u.pathname !== p.pathname ? `url.pathname === '${quoted(u.pathname)}'` : '',
    u.origin === p.origin && u.pathname === p.pathname ? '!url.search && !url.hash' : '',
  ].filter(Boolean)
  return `await page.waitForURL((url) => ${told.join(' && ')})`
}
