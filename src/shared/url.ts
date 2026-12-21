/**
 * Parts of an address, read safely: an address that is no URL gives '' (or what the caller asks for) — never a throw.
 * Each name says which part: `host` keeps the port (a.example:8080), `hostname` does not; an origin is scheme + host.
 */

/** The parse, or none for a text that is no address. */
const parsed = (url: string): URL | undefined => {
  try {
    return new URL(url)
  } catch {
    return undefined
  }
}

/** The host with its port («a.example:8080»); no address — `orElse`. */
export const urlHost = (url: string, orElse = ''): string => parsed(url)?.host ?? orElse

/** The host without the port, lower case («a.example»); no address — ''. */
export const urlHostname = (url: string): string => parsed(url)?.hostname ?? ''

/** The origin («https://a.example»; an opaque one — «null»); no address — ''. */
export const urlOrigin = (url: string): string => parsed(url)?.origin ?? ''

/** The origin of a web page (http / https only); anything else — ''. */
export const webOrigin = (url: string): string => {
  const o = urlOrigin(url)
  return /^https?:/.test(o) ? o : ''
}

/** The site a host belongs to: its last two labels («cdn.a.example» → «a.example»). */
export const baseDomain = (host: string): string => host.split('.').slice(-2).join('.')
