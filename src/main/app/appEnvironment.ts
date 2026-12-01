import { app, session } from 'electron'
import http from 'node:http'
import { parseEnvLines } from '../../shared/agent/agentEnv'
import { proxySetup, type ProxySetup } from '../../shared/proxyEnv'
import { BROWSER_PARTITION } from '../../shared/browser/constants'

/**
 * The app's own environment variables (Настройки → Основное: a line each, «ИМЯ=значение»), put to work at once when
 * saved: into the app's process (every program started after — the terminal's shells, Claude Code, the scenarios —
 * gets them), and the proxy variables also into Chromium's sessions (the browser, the notes' browsers, the app's
 * windows) and Node's own requests (fetch, http). A variable taken out of the lines — its value from before the app
 * set it comes back.
 */
let vars: Record<string, string> = {}
/** The values the process had before the app put its own (undefined — there was none). */
const before = new Map<string, string | undefined>()
let proxy: ProxySetup | undefined
let restoreNode: (() => void) | undefined
let loginHooked = false

/** The variables the settings give (put over any other environment a program is started with). */
export const appEnvVars = (): Record<string, string> => vars

/** The sign-in of a proxy that asks for one (none — not ours, or none given in its address). */
export function proxyLogin(info: { isProxy: boolean; host: string; port: number }): { user: string; pass: string } | undefined {
  if (!info.isProxy) return undefined
  return proxy?.logins.find((l) => l.host === info.host && l.port === info.port)
}

/** The sessions that load pages: the app's windows' and the browser's profile (the notes' browsers share it). */
const sessions = () => [session.defaultSession, session.fromPartition(BROWSER_PARTITION)]

/** The settings' lines put to work (at the start, and each time they are saved). */
export async function applyAppEnv(text: string): Promise<void> {
  const next = parseEnvLines(text)
  // the process: the old ones taken back, the new ones put
  for (const name of Object.keys(vars)) if (!(name in next)) restoreVar(name)
  for (const [name, value] of Object.entries(next)) {
    if (!before.has(name)) before.set(name, process.env[name])
    process.env[name] = value
  }
  vars = next
  proxy = proxySetup(next)
  // Node's own requests
  restoreNode?.()
  restoreNode = proxy && (proxy.node.HTTP_PROXY || proxy.node.HTTPS_PROXY) ? http.setGlobalProxyFromEnv(proxy.node) : undefined
  // the pages
  const config: Electron.ProxyConfig = proxy ? { mode: 'fixed_servers', proxyRules: proxy.rules, proxyBypassRules: proxy.bypass } : { mode: 'system' }
  await Promise.all(sessions().map(async (s) => {
    await s.setProxy(config)
    // (connections open through the old proxy would go on using it)
    await s.closeAllConnections()
  })).catch(() => undefined)
  if (!loginHooked) {
    loginHooked = true
    app.on('login', (e, _wc, _details, info, cb) => {
      const l = proxyLogin(info)
      if (!l) return
      e.preventDefault()
      cb(l.user, l.pass)
    })
  }
}

function restoreVar(name: string): void {
  const was = before.get(name)
  if (was === undefined) delete process.env[name]
  else process.env[name] = was
  before.delete(name)
}
