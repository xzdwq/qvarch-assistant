/**
 * The sites given the Windows sign-in without asking (Настройки → Браузер): the domains as the person typed them →
 * the list Chromium takes. `company.ru` — that very host; `*.company.ru` — every host under it, not itself; `*` alone —
 * every site. An entry not understood gives nothing: it never widens into something the person did not write.
 */

/** The list kept at most, characters. */
const LIST_MAX = 4000
/**
 * What Chromium is told when no domain is listed: a name that no host can have (RFC 2606). An empty list would mean
 * «as Windows decides» — its «Local intranet» zone signs in by itself — not «nobody».
 */
const NOBODY = 'nobody.invalid'
const HOST = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)*$/

/** The host as a browser writes it (lower case, a national name in its ASCII form); not a host — undefined. */
function plainHost(text: string): string | undefined {
  const typed = text.toLowerCase()
  let host: string
  try {
    host = new URL(`http://${typed}`).hostname
  } catch {
    return undefined
  }
  // (a number is turned into an IP address there: only what was typed as one is one)
  if (!HOST.test(host) || (/^[\x20-\x7e]*$/.test(typed) && host !== typed)) return undefined
  return host
}

/** One entry — a domain, or a full address pasted (its host is taken) — as Chromium's pattern; not understood — undefined. */
function patternOf(entry: string): string | undefined {
  if (entry === '*') return '*'
  const host = entry
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^.*@/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
  // («.company.ru» — the same as «*.company.ru», as such lists are often written)
  const under = /^\*?\.(.+)$/.exec(host)
  const plain = plainHost(under ? under[1] : host)
  if (!plain || (under && /^[\d.]+$/.test(plain))) return undefined
  return under ? `*.${plain}` : plain
}

/** The domains the text gives (each once) and the entries not understood; separated by commas, spaces, new lines. */
export function parseSignInDomains(text: string): { domains: string[]; bad: string[] } {
  const domains = new Set<string>()
  const bad: string[] = []
  for (const entry of text.split(/[\s,;]+/).filter(Boolean)) {
    const p = patternOf(entry)
    if (p) domains.add(p)
    else bad.push(entry)
  }
  return { domains: [...domains], bad }
}

/** The list as it is kept: one line, too long — cut between entries (half an entry would be another domain). */
export function cleanSignInDomains(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= LIST_MAX ? line : line.slice(0, LIST_MAX + 1).replace(/[^\s,;]*$/, '').trim()
}

/** The list as Electron's `allowNTLMCredentialsForDomains` takes it; no domain — nobody. */
export const signInAllowlist = (text: string): string => parseSignInDomains(text).domains.join(',') || NOBODY
