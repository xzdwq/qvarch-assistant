import { describe, expect, it } from 'vitest'
import { emptyHttpDoc, kv, type HttpDoc } from '../../src/shared/http'
import { httpFolderText, httpRequestText, upsertHttpFolder, upsertHttpRequest } from '../../src/renderer/src/app/http/agentRequest'
import { agentCode } from '../../src/renderer/src/app/http/features/copy/agent'
import { chainText } from '../../src/renderer/src/app/http/features/chain/agent'
import { settingsText } from '../../src/renderer/src/app/http/features/defaults/agent'
import { takeCurlOf } from '../../src/renderer/src/app/http/features/import/agent'
import { deleteEnv, saveEnv, setVars, varsText } from '../../src/renderer/src/app/http/features/vars/agent'

const doc = (): HttpDoc => ({ ...emptyHttpDoc(), items: [], vars: [kv('base', 'https://a.test'), { ...kv('token', 'S3CRET'), secret: true }], envs: [] })

describe('variables and environments for an agent', () => {
  it('a secret’s value is never read; changed, it stays a secret', () => {
    const d = doc()
    expect(varsText(d)).toContain('token — секрет')
    expect(setVars(d, { set: { token: 'NEW', id: 7 } })).not.toMatch(/S3CRET|NEW/)
    expect(d.vars.find((v) => v.key === 'token')).toMatchObject({ value: 'NEW', secret: true })
    expect(d.vars.find((v) => v.key === 'id')?.value).toBe('7')
    setVars(d, { set: { key: 'k' }, secret: true, remove: ['id'] })
    expect(d.vars.some((v) => v.key === 'id')).toBe(false)
    expect(d.vars.find((v) => v.key === 'key')?.secret).toBe(true)
    expect(() => setVars(d, { set: { 'два слова': '1' } })).toThrow(/Имя переменной/)
    expect(() => setVars(d, {})).toThrow(/Нечего/)
  })
  it('an environment made is not picked unasked; the protection is put on, never taken off — nor copied around', () => {
    const d = doc()
    saveEnv(d, { name: 'Тест', pick: true })
    saveEnv(d, { name: 'Бой', protect: true })
    expect(d.envs!.find((e) => e.id === d.env)?.name).toBe('Тест')
    expect(() => saveEnv(d, { env: 'Бой', protect: false })).toThrow(/только человек/)
    saveEnv(d, { name: 'Бой 2', from: 'Бой' })
    expect(d.envs!.find((e) => e.name === 'Бой 2')?.protected).toBe(true)
    expect(() => deleteEnv(d, 'Бой')).toThrow(/только человек/)
    expect(() => saveEnv(d, { name: 'Тест' })).toThrow(/уже есть/)
    expect(deleteEnv(d, 'Тест')).toContain('Тест')
    expect(d.env).toBeUndefined()
    expect(() => setVars(d, { env: 'Нет', set: { a: '1' } })).toThrow(/Есть: Бой/)
  })
})

describe('a request and a folder by their features’ fields', () => {
  it('form rows, files, a file as the body; what does not fit is said', () => {
    const d = doc()
    const r = upsertHttpRequest(d, { name: 'F', method: 'POST', url: 'x', form: { a: '1' }, files: { doc: 'C:/a.txt' } })
    expect(r.body).toMatchObject({ mode: 'form', rows: [{ key: 'a', value: '1' }, { key: 'doc', value: 'C:/a.txt', file: true }] })
    expect(httpRequestText(r, d)).toContain('doc: C:/a.txt (файл)')
    expect(() => upsertHttpRequest(d, { id: r.id, bodyMode: 'urlencoded', files: { a: 'b' } })).toThrow(/только в form/)
    expect(() => upsertHttpRequest(d, { id: r.id, bodyMode: 'form', body: 'x' })).toThrow(/не текст/)
    upsertHttpRequest(d, { id: r.id, bodyFile: 'C:/b.bin' })
    expect(r.body).toMatchObject({ mode: 'file', file: 'C:/b.bin' })
    upsertHttpRequest(d, { id: r.id, bodyMode: 'none' })
    expect(r.body.mode).toBe('none')
  })
  it('scripts, requests before, options (null — taken away), checks', () => {
    const d = doc()
    const login = upsertHttpRequest(d, { name: 'Вход', url: 'x' })
    const r = upsertHttpRequest(d, { name: 'R', url: 'y', before: ['Вход'], preScript: 'qa.log(1)', postScript: 'return 1', options: { timeoutSec: 5, verify: false }, checks: [{ what: 'status', op: 'is', value: '200' }] })
    expect(r.pre).toEqual({ requests: [login.id], script: 'qa.log(1)' })
    const text = httpRequestText(r, d)
    for (const x of ['Перед запуском: Вход', 'qa.log(1)', 'return 1', 'ждать 5 с', 'Проверки:']) expect(text).toContain(x)
    upsertHttpRequest(d, { id: r.id, options: { timeoutSec: null, verify: null } })
    expect(r.options?.timeoutSec).toBeUndefined()
    expect(r.options?.verify).toBeUndefined()
  })
  it('a folder: made by a path, renamed, moved — never into itself; its common parts and its run', () => {
    const d = doc()
    const f = upsertHttpFolder(d, { name: 'Users', folder: 'Api', headers: { 'X-A': '1' }, auth: { type: 'bearer', token: 'PLAIN' }, stopOn: 'error', data: [{ id: 1 }, { id: 2 }], retries: 2 })
    const api = d.items[0]
    expect(api.type === 'folder' && api.children[0].id).toBe(f.id)
    const text = httpFolderText(f, d)
    for (const x of ['X-A: 1', 'Авторизация: bearer', 'остановка на «error»', 'повторов 2']) expect(text).toContain(x)
    expect(text).not.toContain('PLAIN')
    expect(() => upsertHttpFolder(d, { id: api.id, folder: 'Api/Users' })).toThrow(/в саму себя/)
    expect(() => upsertHttpFolder(d, { id: f.id, data: '[1]' })).toThrow(/список объектов/)
    upsertHttpFolder(d, { id: f.id, name: 'Люди' })
    expect(f.name).toBe('Люди')
  })
  it('cURL into a folder; the common settings', () => {
    const d = doc()
    const made = takeCurlOf(d, { curl: "curl -X POST 'https://a.test/x' -H 'Accept: json' -d '{\"a\":1}'", folder: 'New', name: 'Импорт' })
    expect(made.text).toContain('POST https://a.test/x — «Импорт»')
    expect(d.items[0].name).toBe('New')
    expect(settingsText(d, { timeoutSec: 5, headers: { A: 'b' } })).toMatch(/5 с[\s\S]*A: b/)
    expect(() => settingsText(d, { timeoutSec: 'x' })).toThrow(/timeoutSec/)
  })
  it('code for an agent: the secrets stay names, a typed one is masked', () => {
    const d = doc()
    const r = upsertHttpRequest(d, { name: 'C', url: '{{base}}/x', auth: { type: 'bearer', token: '{{token}}' } })
    for (const lang of ['curl', 'js', 'python']) {
      const code = agentCode(d, r, lang)
      expect(code).toContain('https://a.test/x')
      expect(code).toContain('{{token}}')
      expect(code).not.toContain('S3CRET')
    }
    upsertHttpRequest(d, { id: r.id, auth: { type: 'bearer', token: 'TYPED' } })
    expect(agentCode(d, r, 'curl')).not.toContain('TYPED')
  })
  it('a folder’s run in words: the failed ones with why', () => {
    const d = doc()
    const r = upsertHttpRequest(d, { name: 'A', url: 'x' })
    const text = chainText(d, { plan: { ids: [r.id], stopOn: 'error', rows: [{ id: '1' }, { id: '2' }] }, total: 2, stopped: 'Остановлено', steps: [{ row: 0, id: r.id, status: 200, time: 5, tries: 1 }, { row: 1, id: r.id, status: 500, time: 5, tries: 3, failed: 'ответ 500' }] })
    expect(text).toContain('упало: 1. Остановлено')
    expect(text).toContain('✗ строка 2 (2): GET A → 500 · 5 мс · попыток 3 — ответ 500')
  })
})
