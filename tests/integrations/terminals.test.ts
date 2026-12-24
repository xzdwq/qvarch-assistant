import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TermInfo } from '../../src/shared/terminal'
import { testDir } from '../testTemp'

vi.mock('electron', () => ({ app: {} }))
/** What the fake pseudo-console was made with, and its output / end told by the test. */
const pty = vi.hoisted(() => ({ made: [] as Array<{ data: (d: string) => void; exit: (code: number) => void; written: string[] }> }))
vi.mock('@lydell/node-pty', () => ({
  spawn: () => {
    const data: Array<(d: string) => void> = []
    const exit: Array<(e: { exitCode: number }) => void> = []
    const p = { data: (d: string) => data.forEach((f) => f(d)), exit: (exitCode: number) => exit.forEach((f) => f({ exitCode })), written: [] as string[] }
    pty.made.push(p)
    return { onData: (f: (d: string) => void) => data.push(f), onExit: (f: (e: { exitCode: number }) => void) => exit.push(f), write: (d: string) => p.written.push(d), resize: () => undefined, kill: () => undefined }
  },
}))
vi.mock('../../src/main/terminal/windowsEnv', () => ({ windowsShellEnv: async (e: Record<string, string>) => e }))
/** The project readings going on, each answered by the test. */
const readings = vi.hoisted(() => [] as Array<{ cwd: string; done: (i: TermInfo) => void }>)
vi.mock('../../src/main/terminal/projectInfo', () => ({
  ToolVersions: class {},
  gitHere: () => undefined,
  findUp: () => undefined,
  readProjectInfo: (cwd: string) => new Promise<TermInfo>((done) => readings.push({ cwd, done })),
}))

import { Terminals, type SshShells } from '../../src/main/terminal/terminals'
import { termTools } from '../../src/main/tools/termTools'
import type { ToolCtx } from '../../src/main/mcpTools'
import type { TermProcess } from '../../src/main/terminal/termProcess'

const prompt = (cwd: string, n: number) => `\x1b]633;QV;${cwd}||||${n}|1|\x07PS> `
const accepted = (line: string) => `\x1b]633;QC;${Buffer.from(line).toString('base64')}\x07`
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function terminals(ssh?: SshShells) {
  const lines: Array<[string, string]> = []
  const t = new Terminals(testDir('term-'), () => undefined, () => undefined, () => undefined, ssh, undefined, (line, cwd) => lines.push([line, cwd]))
  return { t, lines }
}
const shell = async (t: Terminals) => {
  const s = await t.create()
  return { s, p: pty.made.at(-1)! }
}
afterEach(() => {
  readings.length = 0
  vi.useRealTimers()
})

describe('a shell’s marks', () => {
  it('a prompt and the next line accepted in one piece: the next command runs; every line goes to the log', async () => {
    const { t, lines } = terminals()
    const { s, p } = await shell(t)
    p.data(prompt('C:\\a', 0))
    p.data(`${accepted('one')}1\r\n${prompt('C:\\a', 1)}two\r\n${accepted('two')}`)
    expect(t.list()[0].busy).toBe(true)
    p.data(`2\r\n${prompt('C:\\a', 2)}`)
    expect(t.list()[0].busy).toBe(false)
    expect(lines.map(([l]) => l)).toEqual(['one', 'two'])
    t.kill(s.id)
  })
  it('a mark cut at its very start still ends the command', async () => {
    const { t } = terminals()
    const { p } = await shell(t)
    p.data(accepted('x'))
    const end = prompt('C:\\a', 1)
    p.data(`out\r\n${end.slice(0, 4)}`)
    expect(t.list()[0].busy).toBe(true)
    p.data(end.slice(4))
    expect(t.list()[0].busy).toBe(false)
  })
  it('the reactions read the output of each command, not the prompts and the typing', async () => {
    const { t } = terminals()
    t.setConfig({ watches: [{ id: 'w', name: 'Ошибки', patterns: 'error', ignoreCase: true, word: false, color: 'red', on: true }] })
    const { p } = await shell(t)
    p.data(prompt('C:\\error', 0))
    p.data(`echo error\r\n${accepted('a')}fine\r\n${prompt('C:\\error', 1)}echo error\r\n${accepted('b')}error: two\r\n${prompt('C:\\error', 2)}`)
    expect(t.alerts().list).toMatchObject([{ count: 1, line: 'error: two' }])
  })
  it('Enter: a fresh shell is busy at once; one that reports its lines — when it accepts one', async () => {
    const { t } = terminals()
    const { s, p } = await shell(t)
    t.write(s.id, 'dir\r')
    expect(t.list()[0].busy).toBe(true)
    p.data(prompt('C:\\a', 0))
    p.data(`${accepted('dir')}x\r\n${prompt('C:\\a', 1)}`)
    // (a line going on: no command started)
    t.write(s.id, 'if (1) {\r')
    expect(t.list()[0].busy).toBe(false)
    p.data(accepted('if (1) {\n}'))
    expect(t.list()[0].busy).toBe(true)
  })
})

describe('the folder of a shell', () => {
  it('is known at once; an earlier folder’s reading that comes later is dropped', async () => {
    const { t, lines } = terminals()
    const { p } = await shell(t)
    p.data(prompt('C:\\repo', 0))
    p.data(prompt('C:\\other', 1))
    expect(t.list()[0].info.cwd).toBe('C:\\other')
    p.data(accepted('dir'))
    expect(lines).toEqual([['dir', 'C:\\other']])
    const of = (cwd: string) => readings.find((r) => r.cwd === cwd)!
    of('C:\\other').done({ cwd: 'C:\\other' })
    of('C:\\repo').done({ cwd: 'C:\\repo', branch: 'main' })
    await wait(0)
    expect(t.list()[0].info).toEqual({ cwd: 'C:\\other' })
  })
})

describe('a server’s shell', () => {
  const server = () => {
    const made: Array<{ killed: boolean; end: () => void; say: (d: string) => void; written: string[] }> = []
    const ssh: SshShells = {
      label: () => ({ title: 'srv', host: 'host' }),
      open: async () => {
        await wait(0)
        const p = { killed: false, end: () => undefined as void, say: (_: string) => undefined as void, written: [] as string[] }
        made.push(p)
        return { write: (d) => void p.written.push(d), resize: () => undefined, kill: () => void (p.killed = true), onData: (cb) => void (p.say = cb), onExit: (cb) => void (p.end = () => cb(0)) } satisfies TermProcess
      },
    }
    return { made, ...terminals(ssh) }
  }
  it('connected again twice at once: one connection stays, the other is let go', async () => {
    const { made, t } = server()
    const s = await t.createSsh('x')
    made[0].end()
    await Promise.all([t.restart(s.id), t.restart(s.id)])
    expect(made).toHaveLength(3)
    expect(made.filter((p) => !p.killed)).toHaveLength(2)
    t.kill(s.id)
    expect(made.slice(1).every((p) => p.killed)).toBe(true)
  })
  it('term_run where the folder is not known: waits for the output to go quiet', async () => {
    const { made, t } = server()
    const s = await t.createSsh('x')
    vi.useFakeTimers()
    const run = termTools({ terminals: () => t, ui: async () => undefined } as unknown as ToolCtx).find((x) => x.name === 'term_run')!
    let answer: unknown
    void Promise.resolve(run.run({ id: s.id, command: 'uptime', wait: 30 })).then((r) => (answer = r))
    await vi.advanceTimersByTimeAsync(900)
    expect(made[0].written).toEqual(['uptime\r'])
    expect(answer).toBeUndefined()
    made[0].say('uptime\r\n')
    await vi.advanceTimersByTimeAsync(1500)
    made[0].say('up 5 days\r\n$ ')
    await vi.advanceTimersByTimeAsync(1500)
    expect(answer).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1500)
    expect(answer).toContain('up 5 days')
  })
})

describe('term_run in a new shell', () => {
  it('its first prompt is not the command’s end', async () => {
    const { t } = terminals()
    vi.useFakeTimers()
    const run = termTools({ terminals: () => t, ui: async () => undefined } as unknown as ToolCtx).find((x) => x.name === 'term_run')!
    const before = pty.made.length
    let answer: unknown
    void Promise.resolve(run.run({ command: 'npm i' })).then((r) => (answer = r))
    await vi.advanceTimersByTimeAsync(100)
    const p = pty.made[before]
    p.data(prompt('C:\\a', 0))
    await vi.advanceTimersByTimeAsync(900)
    expect(answer).toBeUndefined()
    p.data(`npm i\r\n${accepted('npm i')}added 1\r\n${prompt('C:\\a', 1)}`)
    await vi.advanceTimersByTimeAsync(400)
    expect(answer).toMatch(/ждёт команду[^\n]*\nadded 1$/)
  })
})

describe('term_run: a line the shell has not accepted', () => {
  /** A prompt of a shell that tells whether it reports its accepted lines. */
  const ready = (n: number, reports = 1) => `\x1b]633;QV;C:\\a||||${n}|1||${reports}\x07PS> `
  const SCREEN = 'if (1) {\r\n>> \r\n> git push --secret   [History]\r\n'
  /** term_run in a shell (`first` — printed before it: none — the shell still starts), its answer when it comes. */
  const running = async (command: string, first?: string) => {
    const { t } = terminals()
    const { s, p } = await shell(t)
    // (before any output: it is sent on by a timer)
    vi.useFakeTimers()
    if (first) p.data(first)
    const run = termTools({ terminals: () => t, ui: async () => undefined } as unknown as ToolCtx).find((x) => x.name === 'term_run')!
    const got: { answer?: string } = {}
    void Promise.resolve(run.run({ id: s.id, command, wait: 20 })).then((r) => (got.answer = String(r)))
    await vi.advanceTimersByTimeAsync(100)
    return { t, s, p, got }
  }
  it('unfinished: told so, without the screen and the history suggested on it; finished by the next one', async () => {
    const { t, s, p, got } = await running('if (1) {', ready(0))
    p.data(SCREEN)
    await vi.advanceTimersByTimeAsync(3000)
    expect(got.answer).toBeUndefined()
    await vi.advanceTimersByTimeAsync(3000)
    expect(got.answer).toContain('Команда не завершена')
    expect(got.answer).toContain('осталась в строке ввода')
    expect(got.answer).not.toMatch(/History|secret|>>/)
    const run = termTools({ terminals: () => t, ui: async () => undefined } as unknown as ToolCtx).find((x) => x.name === 'term_run')!
    let next: unknown
    void Promise.resolve(run.run({ id: s.id, command: '"x" }' })).then((r) => (next = r))
    await vi.advanceTimersByTimeAsync(100)
    p.data(`${SCREEN}${accepted('if (1) {\n"x" }')}x\r\n${ready(1)}`)
    await vi.advanceTimersByTimeAsync(600)
    expect(next).toMatch(/\nx$/)
  })
  it('a shell slow to start: waited for, not called unfinished', async () => {
    const { p, got } = await running('dir')
    await vi.advanceTimersByTimeAsync(3000)
    p.data(ready(0))
    await vi.advanceTimersByTimeAsync(8000)
    expect(got.answer).toBeUndefined()
    p.data(`dir\r\n${accepted('dir')}files\r\n${ready(1)}`)
    await vi.advanceTimersByTimeAsync(600)
    expect(got.answer).toMatch(/\nfiles$/)
  })
  it('still not accepted at the limit in a shell just started: both reasons told, no screen', async () => {
    const { p, got } = await running('if (1) {')
    p.data(`${ready(0)}${SCREEN}`)
    await vi.advanceTimersByTimeAsync(21_000)
    expect(got.answer).toContain('ещё запускается, или команда не завершена')
    expect(got.answer).not.toMatch(/History|secret/)
  })
  it('accepted and still running at the limit: its output so far', async () => {
    const { p, got } = await running('npm i', ready(0))
    p.data(`npm i\r\n> npm i secret   [History]\r\n${accepted('npm i')}added 1\r\n`)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(got.answer).toBeUndefined()
    await vi.advanceTimersByTimeAsync(11_000)
    expect(got.answer).toMatch(/ещё выполняется[^\n]*\nadded 1$/)
  })
  it('a shell that does not report its lines: all it printed, as it was', async () => {
    const { p, got } = await running('dir', ready(0, 0))
    p.data(`dir\r\nfiles\r\n${ready(1, 0)}`)
    await vi.advanceTimersByTimeAsync(3000)
    expect(got.answer).toContain('files')
  })
})
