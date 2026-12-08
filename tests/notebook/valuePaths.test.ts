import { describe, expect, it } from 'vitest'
import { interpolate, missingValuesError, resolvePath } from '../../src/notebook/domain/values'

const ctx = {
  token: { status: 200, ok: true, body: { access_token: 'T', refresh: null, list: [{ id: 7 }] } },
  name: 'abc',
}

describe('a path into the note values', () => {
  it('found: fields, items, .length; a field holding null is there (empty in text)', () => {
    expect(resolvePath(ctx, 'token.body.access_token')).toEqual({ ok: true, value: 'T' })
    expect(resolvePath(ctx, 'token.body.list[0].id')).toEqual({ ok: true, value: 7 })
    expect(resolvePath(ctx, 'token.body["access_token"]')).toEqual({ ok: true, value: 'T' })
    expect(resolvePath(ctx, 'token.body.list.length')).toEqual({ ok: true, value: 1 })
    expect(resolvePath(ctx, 'name.length')).toEqual({ ok: true, value: 3 })
    expect(resolvePath(ctx, 'token.body.refresh')).toEqual({ ok: true, value: null })
    expect(interpolate('Bearer {{ token.body.refresh }}', ctx).text).toBe('Bearer ')
  })
  it('a field the value has not is no value — never an empty one; where it stopped and what is there is said', () => {
    const r = resolvePath(ctx, 'token.access_token')
    expect(r.ok).toBe(false)
    expect(r.broken).toBe('в token нет .access_token — там ключи: status, ok, body')
    expect(resolvePath(ctx, 'token.body.list[3]').broken).toBe('в token.body.list нет [3] — там массив · 1')
    expect(resolvePath(ctx, 'name.first').broken).toBe('в name нет .first — там string')
    expect(resolvePath(ctx, 'token.body.toString').ok).toBe(false)
  })
  it('a name the note has not — missing, not broken (the HTTP variables may have it)', () => {
    expect(resolvePath(ctx, 'host')).toEqual({ ok: false })
  })
  it('filled text: unknown and broken paths stay as written and are listed', () => {
    const r = interpolate('Bearer {{ token.access_token }} {{ host }}', ctx)
    expect(r.text).toBe('Bearer {{ token.access_token }} {{ host }}')
    expect(r.missing).toEqual(['token.access_token', 'host'])
    expect(r.broken).toEqual([{ path: 'token.access_token', why: 'в token нет .access_token — там ключи: status, ok, body' }])
  })
  it('the error says a value not there yet and a wrong path apart — never «run the block» for a block that ran', () => {
    const r = interpolate('{{ token.access_token }}', ctx)
    expect(missingValuesError(r.missing, r.broken)).toBe('Неверный путь к значению:\n{{token.access_token}}: в token нет .access_token — там ключи: status, ok, body')
    const both = interpolate('{{ host }} {{ token.access_token }}', ctx)
    expect(missingValuesError(both.missing, both.broken)).toBe('Нет значения: {{host}} — выполните блок, который его даёт\nНеверный путь к значению:\n{{token.access_token}}: в token нет .access_token — там ключи: status, ok, body')
    expect(missingValuesError(['host'])).toBe('Нет значения: {{host}} — выполните блок, который его даёт')
  })
})
