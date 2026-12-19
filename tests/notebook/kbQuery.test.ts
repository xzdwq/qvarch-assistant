import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { kbMatch } from '../../src/shared/notebook/kbQuery'

describe('kbMatch', () => {
  it('words as prefixes; a long word without its ending (word forms)', () => {
    const q = kbMatch('расширения плеера')!
    expect(q).toContain('"расширен"*')
    // (at least 4 letters kept: «плеера» → «плее», which finds плеер / плеера / плееру)
    expect(q).toContain('"плее"*')
    expect(q).toContain(' OR ')
  })
  it('a short word whole; digits and latin too', () => {
    expect(kbMatch('API v2')).toBe('"api"* OR "v2"*')
  })
  it('nothing of FTS syntax gets through: the query runs on a real FTS5 table', () => {
    const db = new DatabaseSync(':memory:')
    db.exec("CREATE VIRTUAL TABLE t USING fts5(x, tokenize='unicode61 remove_diacritics 2'); INSERT INTO t VALUES ('a b c');")
    for (const s of ['a"b*c:-', 'NEAR(a b)', 'x AND OR NOT', '(a) ^b {c}', "o'k"]) {
      const q = kbMatch(s)
      if (q) expect(() => db.prepare('SELECT * FROM t WHERE t MATCH ?').all(q)).not.toThrow()
    }
    db.close()
  })
  it('empty or only symbols — none', () => {
    expect(kbMatch('')).toBeUndefined()
    expect(kbMatch('  -*"  ')).toBeUndefined()
  })
  it('the same word once', () => {
    expect(kbMatch('тест тест')).toBe('"тест"*')
  })
})
