import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Safe } from '../../src/main/safe/safe'
import type { KeyWrap } from '../../src/main/safe/safeKeys'
import { IMAGE_REL } from '../../src/shared/mediaEmbed'
import { cleanSafePrefs, FREE_TRIES, pinError, waitAfter, type SafePinChoice } from '../../src/shared/safe/safe'
import { safeIdOf, safeImageOf, safeImageRel, safePath } from '../../src/shared/safe/safePath'
import { testDir } from '../testTemp'

/** A computer's Windows: what it wrapped only it opens. */
const windowsOf = (name: string): KeyWrap => ({
  available: () => true,
  wrap: (t) => Buffer.from(`${name}|${t}`).toString('base64'),
  unwrap: (w) => {
    const [who, t] = Buffer.from(w, 'base64').toString().split('|')
    if (who !== name) throw new Error('another user')
    return t
  },
})
const own = (pin = '1234'): SafePinChoice => ({ kind: 'own', pin })
const common = (pin = '4321'): SafePinChoice => ({ kind: 'common', pin })
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5)
/** Everything the safe has on the disk, as text. */
function allFiles(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((e) => (e.isDirectory() ? allFiles(join(dir, e.name)) : readFileSync(join(dir, e.name), 'latin1') + readFileSync(join(dir, e.name), 'utf8')))
    .join('\n')
}
function make(root = testDir('safe-'), pc = 'pc') {
  const clock = { now: 1_000_000 }
  const safe = new Safe(root, windowsOf(pc), async (f) => rmSync(f, { recursive: true }), () => clock.now)
  const dir = join(root, 'safe')
  return { root, dir, clock, safe, files: () => allFiles(dir), fileOf: (id: string) => join(dir, `${id}.qsafe`) }
}

// (a key made of a PIN is slow on purpose: a busy machine needs more than the default 5 s)
describe('the safe: a document under its own PIN', { timeout: 60_000 }, () => {
  it('made, saved, locked, opened by the PIN; nothing of it readable on the disk', () => {
    const { safe, files } = make()
    const d = safe.create('Мои пароли', own())
    safe.save(d.id, 'секретный текст')
    safe.lock(d.id)
    expect(files()).not.toMatch(/секретный|пароли|1234/)
    expect(safe.list()).toMatchObject({ docs: [{ id: d.id, title: 'Мои пароли', pin: 'own' }], hasPin: false })
    expect(safe.open(d.id, '1234')).toBe('секретный текст')
  })
  it('locked — neither saved, nor given a new PIN, nor its files reached', () => {
    const { safe } = make()
    const d = safe.create('a', own())
    const rel = safe.saveImage(d.id, PNG)
    safe.lock()
    for (const act of [() => safe.save(d.id, 'x'), () => safe.setPin(d.id, own('1111')), () => safe.readImage(rel), () => safe.saveImage(d.id, PNG), () => safe.loadRuns(d.id), () => safe.saveRuns(d.id, '{}')]) expect(act).toThrow(/заблокирован/)
  })
  it('a new PIN: the old one opens no more, the text stays', () => {
    const { safe } = make()
    const d = safe.create('a', own())
    safe.save(d.id, 'text')
    safe.setPin(d.id, own('1111'))
    expect(() => safe.open(d.id, '1234')).toThrow(/Неверный/)
    expect(safe.open(d.id, '1111')).toBe('text')
  })
  it('wrong PINs in a row: a wait, kept over a restart, the right one waits too; then a right one clears them', () => {
    const { safe, root, clock } = make()
    const d = safe.create('a', own())
    for (let i = 0; i < FREE_TRIES; i++) expect(() => safe.open(d.id, '0000')).toThrow(/Неверный/)
    expect(() => make(root).safe.open(d.id, '1234')).toThrow(/Слишком много/)
    clock.now += waitAfter(FREE_TRIES)
    expect(safe.open(d.id, '1234')).toBe('')
    expect(() => safe.open(d.id, '0000')).toThrow(/^Неверный ПИН$/)
  })
  it('a file changed or put in place of another does not open', () => {
    const { safe, fileOf } = make()
    const a = safe.create('a', own())
    const b = safe.create('b', own())
    writeFileSync(fileOf(b.id), JSON.stringify({ ...JSON.parse(readFileSync(fileOf(a.id), 'utf8')), id: b.id }))
    expect(() => safe.open(b.id, '1234')).toThrow()
  })
  it('a document of the version with a spare code: opens by its PIN, the spare code is taken out of it', () => {
    const { safe, fileOf } = make()
    const d = safe.create('a', own())
    const f = JSON.parse(readFileSync(fileOf(d.id), 'utf8'))
    writeFileSync(fileOf(d.id), JSON.stringify({ ...f, codes: { ...f.codes, spare: f.codes.pin } }))
    expect(safe.open(d.id, '1234')).toBe('')
    expect(Object.keys(JSON.parse(readFileSync(fileOf(d.id), 'utf8')).codes)).toEqual(['pin'])
  })
  it('renamed without the PIN, deleted with its files; a bad id reaches no file', async () => {
    const { safe, dir } = make()
    const d = safe.create('  ', own())
    expect(d.title).toBe('Без названия')
    expect(safe.rename(d.id, 'Новое').title).toBe('Новое')
    safe.saveImage(d.id, PNG)
    await safe.remove(d.id)
    expect(safe.list().docs).toEqual([])
    expect(readdirSync(dir).filter((n) => n.includes(d.id))).toEqual([])
    expect(() => safe.open('../settings', '1234')).toThrow(/Недопустимый/)
  })
})

describe('the safe: its own PIN, taken by documents', { timeout: 60_000 }, () => {
  it('set by the first document that takes it; the next ones have to know it', () => {
    const { safe, files } = make()
    const a = safe.create('a', common())
    expect(safe.list()).toMatchObject({ docs: [{ pin: 'common' }], hasPin: true })
    expect(() => safe.create('b', common('0000'))).toThrow(/Неверный/)
    expect(safe.list().docs).toHaveLength(1)
    const b = safe.create('b', common())
    safe.save(b.id, 'text b')
    safe.lock()
    expect(files()).not.toMatch(/text b|4321/)
    expect([safe.open(a.id, '4321'), safe.open(b.id, '4321')]).toEqual(['', 'text b'])
  })
  it('changed: every document under it follows — locked ones too; those with their own PIN do not', () => {
    const { safe } = make()
    safe.setCommonPin('4321')
    const [a, b, c] = [safe.create('a', common()), safe.create('b', common()), safe.create('c', own())]
    safe.save(a.id, 'text a')
    safe.lock()
    expect(() => safe.setCommonPin('5555')).toThrow(/4 цифры/)
    expect(() => safe.setCommonPin('5555', '0000')).toThrow(/Неверный/)
    safe.setCommonPin('5555', '4321')
    expect(() => safe.open(a.id, '4321')).toThrow(/Неверный/)
    expect([safe.open(a.id, '5555'), safe.open(b.id, '5555'), safe.open(c.id, '1234')]).toEqual(['text a', '', ''])
  })
  it('no document under it: set anew without the current one', () => {
    const { safe } = make()
    safe.setCommonPin('4321')
    safe.setCommonPin('5555')
    expect(() => safe.create('a', common('4321'))).toThrow(/Неверный/)
    expect(safe.create('a', common('5555')).pin).toBe('common')
  })
  it('an opened document goes over from one to the other and back', () => {
    const { safe } = make()
    const d = safe.create('a', own())
    safe.save(d.id, 'text')
    safe.setPin(d.id, common())
    expect(safe.list().docs[0].pin).toBe('common')
    expect(() => safe.open(d.id, '1234')).toThrow(/Неверный/)
    expect(safe.open(d.id, '4321')).toBe('text')
    safe.setPin(d.id, own('7777'))
    expect(safe.open(d.id, '7777')).toBe('text')
  })
  it('its wrong tries are counted for all the documents under it together', () => {
    const { safe } = make()
    const [a, b, c] = [safe.create('a', common()), safe.create('b', common()), safe.create('c', own())]
    for (let i = 0; i < FREE_TRIES; i++) expect(() => safe.open(i % 2 ? a.id : b.id, '0000')).toThrow(/Неверный/)
    expect(() => safe.open(a.id, '4321')).toThrow(/Слишком много/)
    expect(safe.open(c.id, '1234')).toBe('')
  })
})

describe('the safe: its pictures and results', { timeout: 60_000 }, () => {
  it('kept encrypted, read back; a picture gone from the text goes at the next opening', () => {
    const { safe, dir, files } = make()
    const d = safe.create('a', own())
    const [kept, gone] = [safe.saveImage(d.id, PNG), safe.saveImage(d.id, PNG)]
    safe.saveRuns(d.id, '{"out":"итог запуска"}')
    safe.save(d.id, `текст\n![[${kept}|300]]\n`)
    expect(IMAGE_REL.test(kept)).toBe(true)
    expect(files()).not.toMatch(/PNG|итог/)
    // (an undo may still bring its line back)
    expect([...safe.readImage(gone)]).toEqual([...PNG])
    safe.lock()
    safe.open(d.id, '1234')
    expect([...safe.readImage(kept)]).toEqual([...PNG])
    expect(() => safe.readImage(gone)).toThrow(/нет в документе/)
    expect(safe.loadRuns(d.id)).toBe('{"out":"итог запуска"}')
    expect(existsSync(join(dir, `${d.id}.files`))).toBe(true)
  })
  it('only pictures are taken; a bad name reaches no file', () => {
    const { safe } = make()
    const d = safe.create('a', own())
    expect(() => safe.saveImage(d.id, Uint8Array.of(1, 2, 3))).toThrow(/не изображение/)
    expect(() => safe.readImage('.images/2026.png')).toThrow(/Недопустимый/)
    expect(() => safe.readImage(`.images/safe.${d.id}.runs`)).toThrow()
    expect(safe.loadRuns(d.id)).toBeUndefined()
  })
  it('the names: a path and a picture tell whose they are', () => {
    expect(safeIdOf(safePath('a-1'))).toBe('a-1')
    expect(safeIdOf('Заметка.md')).toBeUndefined()
    expect(safeImageOf(safeImageRel('a-1', 'ff.png'))).toEqual({ id: 'a-1', file: 'ff.png' })
    expect(safeImageOf('.images/2026-10-19-1a2b3c4d.png')).toBeUndefined()
  })
})

describe('the safe on another computer', { timeout: 60_000 }, () => {
  it('nothing opens until the key file is loaded; then both kinds of PIN do, its own documents stay', () => {
    const a = make()
    const [mine, under] = [a.safe.create('mine', own()), a.safe.create('under', common())]
    a.safe.save(mine.id, 'text')
    const keyFile = a.safe.exportKey()
    const b = make(a.root, 'other')
    expect(b.safe.list().docs.every((d) => d.noKey)).toBe(true)
    expect(b.safe.list().hasPin).toBe(false)
    for (const id of [mine.id, under.id]) expect(() => b.safe.open(id, '1234')).toThrow(/файл-ключ/)
    // (a safe PIN of its own made meanwhile)
    const here = b.safe.create('here', common('9999'))
    expect(b.safe.importKey(keyFile)).toBe(1)
    expect(b.safe.open(mine.id, '1234')).toBe('text')
    expect(b.safe.open(under.id, '4321')).toBe('')
    expect(b.safe.open(here.id, '9999')).toBe('')
    expect(Object.fromEntries(b.safe.list().docs.map((d) => [d.title, d.pin]))).toEqual({ mine: 'own', under: 'other', here: 'common' })
    expect(() => b.safe.importKey('{}')).toThrow(/не файл-ключ/)
  })
  it('a computer with no safe PIN takes the one of the key file', () => {
    const a = make()
    const d = a.safe.create('a', common())
    const b = make(undefined, 'other')
    b.safe.importKey(a.safe.exportKey())
    writeFileSync(b.fileOf(d.id), readFileSync(a.fileOf(d.id)))
    expect(b.safe.list()).toMatchObject({ docs: [{ pin: 'common' }], hasPin: true })
    expect(b.safe.open(d.id, '4321')).toBe('')
  })
})

it('the PIN typed, the idle time', () => {
  expect(pinError('123')).toMatch(/4 цифры/)
  expect(pinError('1234', '1235')).toMatch(/не совпадают/)
  expect([pinError('1234', '1234'), pinError('1234')]).toEqual(['', ''])
  expect([undefined, { idleMin: 0 }, { idleMin: 7 }, { idleMin: 9999 }].map((p) => cleanSafePrefs(p).idleMin)).toEqual([5, 5, 7, 240])
})
