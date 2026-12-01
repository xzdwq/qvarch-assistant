/**
 * The app's proxy, given as the environment variables every tool knows (HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, NO_PROXY —
 * any case): turned into Chromium's rules for the pages (the browser, the notes' browsers, the app's own windows) and
 * handed as they are to Node's requests and to every program the app starts. A proxy's sign-in in its address
 * (http://user:pass@host:port) — Chromium takes no sign-in in its rules: answered when the proxy asks for it.
 */
export interface ProxySetup {
  /** Chromium's `proxyRules` («http=…;https=…;fallback»). */
  rules: string
  /** Chromium's `proxyBypassRules` (NO_PROXY). */
  bypass: string
  /** The sign-ins of the proxies (by host:port). */
  logins: Array<{ host: string; port: number; user: string; pass: string }>
  /** What Node's built-in proxy is given (the variables under their usual names). */
  node: { HTTP_PROXY?: string; HTTPS_PROXY?: string; NO_PROXY?: string }
}

/** A variable by name, any case (Windows and Unix spell them both ways). */
export function envValue(env: Record<string, string | undefined>, name: string): string | undefined {
  const key = Object.keys(env).find((k) => k.toUpperCase() === name)
  const v = key === undefined ? undefined : env[key]?.trim()
  return v || undefined
}

/** A proxy's address as Chromium takes it (scheme://host:port, no sign-in) and its sign-in. */
function proxyOf(value: string): { uri: string; login?: { host: string; port: number; user: string; pass: string } } | undefined {
  try {
    const u = new URL(/^[a-z][\w+.-]*:\/\//i.test(value) ? value : `http://${value}`)
    const scheme = u.protocol.replace(/:$/, '')
    const port = Number(u.port) || (scheme === 'https' ? 443 : scheme.startsWith('socks') ? 1080 : 80)
    const uri = `${scheme}://${u.hostname}:${port}`
    const login = u.username ? { host: u.hostname, port, user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) } : undefined
    return { uri, login }
  } catch {
    return undefined
  }
}

/**
 * NO_PROXY as Chromium's bypass list: «example.com» — the domain and its subdomains (as curl takes it), «.example.com»
 * — its subdomains, an address or a network (10.0.0.0/8) as is.
 */
function bypassOf(noProxy: string): string {
  const out: string[] = []
  for (const raw of noProxy.split(/[,\s]+/)) {
    const e = raw.trim()
    if (!e) continue
    if (/^[\d.:/[\]]+$/.test(e) || e.includes('*') || e === 'localhost') out.push(e)
    else if (e.startsWith('.')) out.push(`*${e}`)
    else out.push(e, `*.${e}`)
  }
  return out.join(',')
}

/** The proxy the variables ask for; none — no proxy variable (the system's settings stay), or NO_PROXY=* (none at all). */
export function proxySetup(env: Record<string, string | undefined>): ProxySetup | undefined {
  const http = envValue(env, 'HTTP_PROXY')
  const https = envValue(env, 'HTTPS_PROXY')
  const all = envValue(env, 'ALL_PROXY')
  const noProxy = envValue(env, 'NO_PROXY') ?? ''
  if (!http && !https && !all) return undefined
  const parts: string[] = []
  const logins: ProxySetup['logins'] = []
  const add = (value: string | undefined, scheme?: string) => {
    const p = value ? proxyOf(value) : undefined
    if (!p) return
    parts.push(scheme ? `${scheme}=${p.uri}` : p.uri)
    if (p.login && !logins.some((l) => l.host === p.login!.host && l.port === p.login!.port)) logins.push(p.login)
  }
  add(http, 'http')
  add(https, 'https')
  add(all)
  const everything = noProxy.split(/[,\s]+/).includes('*')
  return {
    rules: everything ? 'direct://' : parts.join(';'),
    bypass: everything ? '' : bypassOf(noProxy),
    logins: everything ? [] : logins,
    node: { ...(http ? { HTTP_PROXY: http } : {}), ...(https ? { HTTPS_PROXY: https } : {}), ...(noProxy ? { NO_PROXY: noProxy } : {}) },
  }
}
