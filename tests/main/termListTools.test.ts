import { describe, expect, it } from 'vitest'
import type { TermConfig } from '../../src/shared/terminal'
import type { SshSession, SshSessionInput } from '../../src/shared/ssh/sessions'
import { qvarchTools, type ToolCtx } from '../../src/main/mcpTools'

/** The terminal's tools over settings and sessions held in memory. */
function setup(cfg: Partial<TermConfig> = {}, sessions: SshSession[] = []) {
  const s = { cfg: { presets: [], vars: [], watches: [], profile: true, ...cfg } as TermConfig, sessions, saves: 0, sent: undefined as SshSessionInput | undefined }
  const ctx = {
    termConfig: () => s.cfg,
    setTermConfig: (p: Partial<TermConfig>) => void ((s.cfg = { ...s.cfg, ...p }), s.saves++),
    sshSessions: () => s.sessions,
    saveSshSession: (x: SshSessionInput) => ((s.sent = x), { ...x, id: x.id || 'new', hasPassword: false, hasPassphrase: false }),
    deleteSshSession: (id: string) => void (s.sessions = s.sessions.filter((x) => x.id !== id)),
  } as unknown as ToolCtx
  const tools = new Map(qvarchTools(ctx).map((t) => [t.name, t]))
  const call = (name: string, a: Record<string, unknown> = {}) => tools.get(name)!.run(a)
  const risk = (name: string, a: Record<string, unknown>) => {
    const r = tools.get(name)!.risk
    return typeof r === 'function' ? r(a) : r
  }
  return { s, call, risk }
}

describe('presets in the agent’s hands', () => {
  it('many at once in a group; sent again — nothing doubled', async () => {
    const { s, call } = setup()
    const items = ['a', 'b'].map((n) => ({ name: n, cmd: `cd 'C:\\work\\${n}'`, group: 'work' }))
    await call('term_preset_save', { items })
    expect(s.cfg.presets).toMatchObject(items.map((x) => ({ ...x, run: true })))
    expect(await call('term_preset_save', { items: [...items, { name: 'c', cmd: 'ls' }] })).toMatch(/Добавлено 1: «c»[\s\S]*не тронуты 2/)
    expect(s.cfg.presets).toHaveLength(3)
    expect(await call('term_presets')).toContain("cd 'C:\\work\\a'")
  })
  it('one bad item — nothing kept: no command, a broken insert, an unknown id, another preset by that name', async () => {
    const { s, call } = setup({ presets: [{ id: 'p', name: 'x', cmd: 'one', run: true }] })
    const good = { name: 'ok', cmd: 'ls' }
    for (const bad of [{ name: 'no' }, { name: 'js', cmd: 'echo {{ a b }}' }, { id: 'gone', cmd: 'ls' }, { name: 'x', cmd: 'two' }, { name: 'n', cmd: 5 }])
      await expect(call('term_preset_save', { items: [good, bad] }), JSON.stringify(bad)).rejects.toThrow('Ничего не сохранено')
    await expect(call('term_preset_save', {})).rejects.toThrow('items')
    expect(s.saves).toBe(0)
    await call('term_preset_save', { items: [{ name: 'asks', cmd: 'x {{?Ключ задачи}} {{?port=1}}' }] })
    expect(s.saves).toBe(1)
  })
  it('changed by id — only what is sent; a known command changed is asked about, a new one or a new name — not', async () => {
    const { s, call, risk } = setup({ presets: [{ id: 'p', name: 'x', cmd: 'one', run: false, group: 'g' }] })
    await call('term_preset_save', { items: [{ id: 'p', name: 'y', group: '' }] })
    expect(s.cfg.presets).toEqual([{ id: 'p', name: 'y', cmd: 'one', run: false }])
    expect(risk('term_preset_save', { items: [{ id: 'p', name: 'y' }, { cmd: 'ls' }] })).toBe('write')
    expect(risk('term_preset_save', { items: [{ id: 'p', cmd: 'rm' }] })).toBe('risky')
  })
  it('deleted by ids: an unknown one — nothing deleted', async () => {
    const { s, call, risk } = setup({ presets: [{ id: 'p', name: 'x', cmd: 'one', run: true }] })
    await expect(call('term_preset_delete', { ids: ['p', 'q'] })).rejects.toThrow('q')
    expect(s.cfg.presets).toHaveLength(1)
    await call('term_preset_delete', { ids: ['p'] })
    expect(s.cfg.presets).toEqual([])
    expect(risk('term_preset_delete', {})).toBe('risky')
  })
})

describe('variables in the agent’s hands', () => {
  const a = { id: 'a', name: 'a', value: '1', js: false }
  it('put where a formula sees them; a broken formula and a taken name refused; a secret’s value not told', async () => {
    const { s, call } = setup({ vars: [a, { id: 't', name: 'apiToken', value: 'qwerty', js: false }] })
    await call('term_var_save', { items: [{ name: 'base', value: 'x', before: 'a' }] })
    expect(s.cfg.vars.map((v) => v.name)).toEqual(['base', 'a', 'apiToken'])
    await expect(call('term_var_save', { items: [{ name: 'f', value: 'a +', js: true }] })).rejects.toThrow('ошибка в выражении')
    await expect(call('term_var_save', { items: [{ name: 'a', value: '2' }] })).rejects.toThrow('id a')
    await expect(call('term_var_save', { items: [{ name: '1a', value: '2' }] })).rejects.toThrow('латинские')
    const told = await call('term_vars')
    expect(told).toContain('apiToken')
    expect(told).not.toContain('qwerty')
  })
  it('what runs code or goes into the person’s commands is asked about; a plain new text is not', () => {
    const { risk } = setup({ vars: [a] })
    const of = (item: Record<string, unknown>) => risk('term_var_save', { items: [item] })
    expect(of({ name: 'b', value: 'x' })).toBe('write')
    expect(of({ id: 'a', before: 'b' })).toBe('write')
    for (const x of [{ name: 'b', value: "sh('x')", js: true }, { name: 'b', value: "{{ sh('x') }}" }, { id: 'a', value: '2' }, { name: 'branch', value: 'x' }]) expect(of(x), JSON.stringify(x)).toBe('risky')
  })
  it('deleted: who still speaks of it is told', async () => {
    const { call } = setup({ vars: [a], presets: [{ id: 'p', name: 'uses', cmd: 'echo {{ a }}', run: true }, { id: 'q', name: 'plain', cmd: 'echo a', run: true }] })
    const said = await call('term_var_delete', { ids: ['a'] })
    expect(said).toContain('«uses»')
    expect(said).not.toContain('«plain»')
  })
})

describe('reactions in the agent’s hands', () => {
  it('a new one is on, named by its word, in a palette colour; switched off by id; a bad regex refused', async () => {
    const { s, call } = setup()
    await call('term_watch_save', { items: [{ patterns: 'error\nfailed' }] })
    expect(s.cfg.watches[0]).toMatchObject({ name: 'error', on: true, ignoreCase: true, color: 'var(--new-watch-1)' })
    await call('term_watch_save', { items: [{ id: s.cfg.watches[0].id, on: false }] })
    expect(s.cfg.watches).toMatchObject([{ patterns: 'error\nfailed', on: false }])
    await expect(call('term_watch_save', { items: [{ patterns: '/(/' }] })).rejects.toThrow('Ничего не сохранено')
    await expect(call('term_watch_save', { items: [{ patterns: ' ' }] })).rejects.toThrow('Ничего не сохранено')
  })
})

describe('SSH sessions in the agent’s hands', () => {
  const kept: SshSession = {
    id: 's', name: 'web', folder: 'Работа', host: 'h', port: 22, user: 'u', startDir: '', followCwd: false, auth: 'password', keyFile: '', via: '', hasPassword: true, hasPassphrase: false,
    forwards: [{ id: 'f1', dir: 'local', bind: '127.0.0.1', port: 8080, toHost: '127.0.0.1', toPort: 80, auto: true }],
  }
  it('a new one: by its key when a key is given, else by a password the person types; no secret is taken', async () => {
    const { s, call, risk } = setup()
    expect(await call('ssh_session_save', { host: 'h', user: 'u' })).toContain('Пароль пользователь введёт')
    expect(s.sent).toMatchObject({ id: '', name: 'u@h', port: 22, auth: 'password', followCwd: true })
    await call('ssh_session_save', { host: 'h', user: 'u', keyFile: 'C:\\k' })
    expect(s.sent?.auth).toBe('key')
    await expect(call('ssh_session_save', { host: 'h', user: 'u', password: 'p' })).rejects.toThrow('не принимает')
    await expect(call('ssh_session_save', { host: 'h', user: 'u', auth: 'magic' })).rejects.toThrow('auth')
    await expect(call('ssh_session_save', { host: 'h' })).rejects.toThrow('пользователя')
    expect(risk('ssh_session_save', { host: 'h' })).toBe('write')
  })
  it('changed: the rest stays; the address changed — the kept password is not carried to the new server', async () => {
    const { s, call, risk } = setup({}, [kept])
    await call('ssh_session_save', { id: 's', name: 'web2' })
    expect(s.sent).toMatchObject({ name: 'web2', host: 'h', folder: 'Работа', followCwd: false, forwards: kept.forwards })
    expect(s.sent?.password).toBeUndefined()
    expect(await call('ssh_session_save', { id: 's', host: 'other' })).toContain('пароль забыт')
    expect(s.sent?.password).toBe('')
    expect(risk('ssh_session_save', { id: 's' })).toBe('risky')
  })
  it('forwards sent whole: the one there keeps its id, a new one never takes it', async () => {
    const { s, call } = setup({}, [kept])
    await call('ssh_session_save', { id: 's', forwards: [{ port: 1, toPort: 2 }, { port: 8080, toPort: 80 }] })
    const [fresh, old] = s.sent!.forwards
    expect(old.id).toBe('f1')
    expect(fresh.id).not.toBe('f1')
  })
  it('the same one twice, one that is not there — refused', async () => {
    const { call } = setup({}, [kept])
    await expect(call('ssh_session_save', { name: 'web', host: 'H', user: 'u' })).rejects.toThrow('уже есть')
    await expect(call('ssh_session_save', { id: 'x', name: 'n' })).rejects.toThrow('Нет сессии')
    await expect(call('ssh_session_delete', { id: 'x' })).rejects.toThrow('Нет сессии')
    expect(await call('ssh_sessions')).toContain('local 8080 → 127.0.0.1:80')
  })
})
