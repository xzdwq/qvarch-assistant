import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Mcp, type McpTool } from '../../src/main/mcp'
import { testDir } from '../testTemp'

/** Says back what it was given. */
const echo: McpTool = { name: 'echo', access: 'read', description: '', inputSchema: { type: 'object', properties: {} }, run: async (a) => String(a.text) }

let dir: string
let mcp: Mcp
beforeEach(async () => {
  dir = testDir('mcp-')
  // (a port of its own: the app's one may be taken by the app)
  writeFileSync(join(dir, 'mcp.json'), JSON.stringify({ on: true, port: 21_000 + Math.floor(Math.random() * 20_000), token: 't'.repeat(32) }))
  mcp = new Mcp(dir, () => [echo], '1')
  await mcp.restart()
})
afterEach(() => mcp.stop())

const callOf = (text: string) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'echo', arguments: { text } } })
/** A body sent in pieces of `size` bytes, each on its own. */
const send = (body: Buffer, size: number) =>
  new Promise<{ status: number; text: string }>((ok, fail) => {
    const req = request(mcp.info().url, { method: 'POST', headers: { Authorization: `Bearer ${mcp.cfg.token}` } }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (d: string) => (text += d))
      res.on('end', () => ok({ status: res.statusCode ?? 0, text }))
    })
    req.on('error', fail)
    void (async () => {
      for (let i = 0; i < body.length; i += size) {
        await new Promise<void>((r) => req.write(body.subarray(i, i + size), () => r()))
        await new Promise((r) => setImmediate(r))
      }
      req.end()
    })()
  })

describe('the MCP server: a request’s body', () => {
  it('letters split between two pieces stay whole', async () => {
    const text = 'Привет — «ёж» 🙂 '.repeat(40)
    const { status, text: body } = await send(Buffer.from(JSON.stringify(callOf(text))), 7)
    expect(status).toBe(200)
    expect(JSON.parse(body).result.content[0].text).toBe(text)
  })
  it('the limit is in bytes; past it — an answer, not a cut connection', async () => {
    // (6 million Cyrillic letters: 12 MB)
    const { status } = await send(Buffer.from(JSON.stringify(callOf('я'.repeat(6_000_000)))), 1024 * 1024)
    expect(status).toBe(413)
  })
})

describe('the stdio bridge', () => {
  /** The bridge given a line: what it wrote back. */
  const bridge = (line: string) =>
    new Promise<string>((ok, fail) => {
      const p = spawn(process.execPath, [mcp.info().bridge], { windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
      let out = ''
      p.stdout.on('data', (d) => (out += d))
      p.on('error', fail)
      p.on('close', () => ok(out))
      p.stdin.end(`${line}\n`)
    })
  it('passes a call and its answer', async () => {
    expect(JSON.parse(await bridge(JSON.stringify(callOf('да')))).result.content[0].text).toBe('да')
  })
  // (each bridge ends once its kept connection does: seconds)
  it('a refused call is answered with an error (never left waiting); a notification — with nothing', { timeout: 40_000 }, async () => {
    const file = join(dir, 'mcp.json')
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), token: 'wrong'.repeat(8) }))
    expect(JSON.parse(await bridge(JSON.stringify(callOf('да'))))).toMatchObject({ id: 1, error: { message: expect.stringContaining('токен') } })
    expect(await bridge(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }))).toBe('')
  })
})
