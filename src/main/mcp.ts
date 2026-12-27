import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { ToolTouches } from '../shared/agent/touches'
import { writeFileSync } from 'node:fs'
import { readJsonFile, writeJsonAtomic } from './fsAtomic'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import type { ToolAccess } from '../shared/agent/turn'
import { areasOf, type ToolArea, type ToolMeta } from '../shared/agent/toolPolicy'
import { MCP_TURN_INSTRUCTIONS, mcpOutsideInstructions } from '../shared/agent/spec/compile'
import { appAreaData } from './tools/areaData'

/**
 * Qvarch as an MCP server for AI assistants (Claude Code in VS Code / the terminal, Claude Desktop): the
 * notebook, its runnable blocks, Jira, the time of «Моя работа», the Браузер — as tools.
 * Streamable HTTP on 127.0.0.1 only, a bearer token, pages of other sites refused (Origin). Plain JSON answers,
 * no sessions. Claude Desktop speaks stdio only: a small bridge (run by the app's own exe as Node) passes its
 * lines here.
 */
export interface McpTool {
  name: string
  /** What it may do (an agent called by someone else than its owner gets the reading ones only). */
  access: ToolAccess
  description: string
  inputSchema: Record<string, unknown>
  run: (args: Record<string, unknown>) => Promise<string>
  /** Where it is wanted (none — a notebook tool): an in-app agent is given the core and its section's tools. */
  areas?: readonly ToolArea[]
  /** How risky a call is (none — by `access`): a risky one waits for its owner's yes. */
  risk?: ToolMeta['risk']
  /** Always in the model's context, unloaded (see ToolMeta). */
  atHand?: ToolMeta['atHand']
  /** How its feature works, in full (see ToolMeta). */
  guide?: ToolMeta['guide']
  /** What a call touches, for the turn's journal (none — the tool itself). */
  touches?: ToolTouches
}
export interface McpConfig {
  on: boolean
  port: number
  token: string
}
export interface McpInfo extends McpConfig {
  url: string
  listening: boolean
  error?: string
  bridge: string
  exe: string
}
/** A request at most, bytes. */
const BODY_MAX = 10 * 1024 * 1024
const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

export class Mcp {
  private server?: Server
  private file: string
  private bridgeFile: string
  cfg: McpConfig
  private listening = false
  private error?: string
  private port = 0

  /** The tools of an agent's turn by its token (Claude Code run by the app: its own tools, for that turn only). */
  private readonly turns = new Map<string, () => McpTool[]>()

  constructor(
    root: string,
    private tools: () => McpTool[],
    private version: string,
  ) {
    this.file = join(root, 'mcp.json')
    this.bridgeFile = join(root, 'mcp-bridge.cjs')
    // none — a new one; a broken one is set aside (its token was given to the clients)
    const c = readJsonFile<Partial<McpConfig>>(this.file) ?? {}
    this.cfg = {
      on: c.on ?? true,
      port: Number(c.port) > 1023 && Number(c.port) < 65536 ? Number(c.port) : 7843,
      token: typeof c.token === 'string' && c.token.length >= 24 ? c.token : randomBytes(24).toString('hex'),
    }
    this.save()
  }
  private save(): void {
    writeJsonAtomic(this.file, this.cfg, 1)
  }
  /** A turn's token: its tools served to whoever brings it, until let go. */
  openTurn(tools: () => McpTool[]): { token: string; url: string; close: () => void } {
    const token = randomBytes(24).toString('hex')
    this.turns.set(token, tools)
    return { token, url: this.info().url, close: () => this.turns.delete(token) }
  }
  info(): McpInfo {
    return { ...this.cfg, port: this.port || this.cfg.port, url: `http://127.0.0.1:${this.port || this.cfg.port}/mcp`, listening: this.listening, error: this.error, bridge: this.bridgeFile, exe: process.execPath }
  }
  async set(patch: Partial<McpConfig> & { newToken?: boolean }): Promise<McpInfo> {
    if (typeof patch.on === 'boolean') this.cfg.on = patch.on
    if (Number(patch.port) > 1023 && Number(patch.port) < 65536) this.cfg.port = Number(patch.port)
    if (patch.newToken) this.cfg.token = randomBytes(24).toString('hex')
    this.save()
    await this.restart()
    return this.info()
  }

  /** The restarts one after another (the start's and the settings' at once would leave a server on the port unheld). */
  private restarting: Promise<void> = Promise.resolve()
  restart(): Promise<void> {
    this.restarting = this.restarting.then(() => this.restartNow())
    return this.restarting
  }
  private async restartNow(): Promise<void> {
    this.stop()
    this.writeBridge()
    if (!this.cfg.on) return
    for (let p = this.cfg.port; p < this.cfg.port + 10; p++) {
      try {
        await this.listen(p)
        this.port = p
        this.listening = true
        this.error = p === this.cfg.port ? undefined : `Порт ${this.cfg.port} занят — работает на ${p}`
        this.writeBridge()
        return
      } catch {
        // busy — the next one
      }
    }
    this.error = `Порты ${this.cfg.port}–${this.cfg.port + 9} заняты`
  }
  stop(): void {
    this.server?.close()
    this.server = undefined
    this.listening = false
    this.port = 0
  }
  private listen(port: number): Promise<void> {
    // a request that broke the handler still gets an answer (and is not an unhandled rejection in main)
    const server = createServer((req, res) =>
      this.handle(req, res).catch((e: unknown) => {
        console.error('[mcp] request failed', e)
        if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } }))
      }),
    )
    return new Promise((ok, fail) => {
      server.once('error', fail)
      server.listen(port, '127.0.0.1', () => {
        this.server = server
        ok()
      })
    })
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const json = (code: number, body?: unknown) => {
      res.writeHead(code, body === undefined ? {} : { 'Content-Type': 'application/json' })
      res.end(body === undefined ? undefined : JSON.stringify(body))
    }
    // a page in a browser never gets in (DNS rebinding, a site calling localhost)
    const origin = req.headers.origin
    if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return json(403, { error: 'origin' })
    if (!(req.url ?? '').startsWith('/mcp')) return json(404)
    const bearer = (req.headers.authorization ?? '').replace(/^Bearer /, '')
    const outside = bearer === this.cfg.token
    const tools = outside ? this.tools : this.turns.get(bearer)
    if (!bearer || !tools) return json(401, { error: 'Нужен токен Qvarch (Настройки → ИИ-агенты)' })
    // (no server-sent stream, no session to end: only POST)
    if (req.method !== 'POST') return json(405)
    // (bytes joined, then decoded once: a letter split between two pieces stays whole)
    const pieces: Buffer[] = []
    let size = 0
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length
      // (past the limit it is read to its end, kept no more: the client hears the answer, not a cut connection)
      if (size <= BODY_MAX) pieces.push(chunk)
    }
    if (size > BODY_MAX) return json(413, { jsonrpc: '2.0', id: null, error: { code: -32600, message: `Запрос больше ${BODY_MAX / 1024 / 1024} МБ` } })
    const raw = Buffer.concat(pieces).toString('utf8')
    let msg: unknown
    try {
      msg = JSON.parse(raw)
    } catch {
      return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    }
    const list = Array.isArray(msg) ? msg : [msg]
    // (null, numbers… in a batch are not calls)
    const calls = list.filter((m): m is Rpc => !!m && typeof m === 'object')
    const out = (await Promise.all(calls.map((m) => this.rpc(m, tools, outside)))).filter((x) => x !== undefined)
    if (!out.length) return json(202)
    json(200, Array.isArray(msg) ? out : out[0])
  }

  /** A call answered; `outside` — a client from outside the app (a turn of ours has its rules in its system part). */
  private async rpc(m: Rpc, tools: () => McpTool[], outside: boolean): Promise<unknown> {
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result })
    const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id, error: { code, message } })
    // a notification / a response: nothing back
    if (m.id === undefined || m.id === null || !m.method) return undefined
    switch (m.method) {
      case 'initialize': {
        const asked = String(m.params?.protocolVersion ?? '')
        return ok({
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'qvarch', title: 'Qvarch Assistant', version: this.version },
          instructions: outside ? mcpOutsideInstructions([...new Set(tools().flatMap((t) => areasOf(t)))], appAreaData(tools())) : MCP_TURN_INSTRUCTIONS,
        })
      }
      case 'ping':
        return ok({})
      case 'tools/list':
        return ok({ tools: tools().map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) })
      case 'tools/call': {
        const name = String(m.params?.name ?? '')
        const t = tools().find((x) => x.name === name)
        if (!t) return fail(-32602, `Нет инструмента ${name}`)
        try {
          const text = await t.run((m.params?.arguments ?? {}) as Record<string, unknown>)
          return ok({ content: [{ type: 'text', text }] })
        } catch (e) {
          return ok({ content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true })
        }
      }
      default:
        return fail(-32601, `Метод ${m.method} не поддерживается`)
    }
  }

  /** The stdio bridge for Claude Desktop (run as: <the app's exe> <this file>, ELECTRON_RUN_AS_NODE=1). */
  private writeBridge(): void {
    const src = `// Qvarch Assistant — MCP over stdio for Claude Desktop: each line goes to the app's local server.
const http = require('http')
const fs = require('fs')
const path = require('path')
const cfgFile = path.join(__dirname, 'mcp.json')
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile, 'utf8')) } catch { return {} } }
const port = ${this.port || this.cfg.port}
let buf = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (d) => {
  buf += d
  let i
  while ((i = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, i).trim()
    buf = buf.slice(i + 1)
    if (line) send(line)
  }
})
// (a refusal by HTTP status alone: said to the client as its call's error — left unanswered, it would wait for ever)
const REFUSED = { 401: 'Qvarch Assistant не принял токен — перезапустите клиент', 413: 'Слишком большой запрос' }
function send(line) {
  let id = null
  try { id = JSON.parse(line).id ?? null } catch {}
  const fail = (message) => { if (id !== null) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message } }) + '\\n') }
  const c = readCfg()
  const req = http.request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + c.token } }, (res) => {
    let body = ''
    res.setEncoding('utf8')
    res.on('data', (x) => (body += x))
    res.on('end', () => {
      if (res.statusCode === 200 && body) process.stdout.write(body.replace(/\\n/g, ' ') + '\\n')
      else if (res.statusCode !== 202) fail(REFUSED[res.statusCode] || 'Qvarch Assistant ответил ошибкой ' + res.statusCode)
    })
  })
  req.on('error', () => fail('Qvarch Assistant не запущен — откройте приложение'))
  req.end(line)
}
`
    writeFileSync(this.bridgeFile, src)
  }
}
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> & { name?: string; arguments?: unknown; protocolVersion?: string } }
