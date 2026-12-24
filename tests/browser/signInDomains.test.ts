import { describe, expect, it } from 'vitest'
import { cleanSignInDomains, parseSignInDomains, signInAllowlist } from '../../src/shared/browser/signInDomains'

const domains = (text: string) => parseSignInDomains(text).domains
/** Whether a host gets the sign-in: Chromium's own rule (each entry — a glob over the whole host, any case). */
const covers = (text: string, host: string) =>
  signInAllowlist(text)
    .split(',')
    .some((p) => new RegExp(`^${p.replace(/[.]/g, '\\.').replace(/\*/g, '.*')}$`, 'i').test(host))

describe('the domains given the Windows sign-in', () => {
  it('separated by commas, spaces, new lines; each once, in any case', () => {
    expect(domains('a.ru, *.b.ru\nc.ru;d.ru  A.RU')).toEqual(['a.ru', '*.b.ru', 'c.ru', 'd.ru'])
  })
  it('a pasted address gives its host — no scheme, port, path, login', () => {
    expect(domains('https://Portal.Company.ru:8443/a/b?c=1#d user@site.ru:80 host. localhost:3000')).toEqual(['portal.company.ru', 'site.ru', 'host', 'localhost'])
  })
  it('a national name in its ASCII form; an IP address as it is', () => {
    expect(domains('пример.рф 10.0.0.5')).toEqual(['xn--e1afmkfd.xn--p1ai', '10.0.0.5'])
  })
  it('company.ru — that host only; *.company.ru — the hosts under it only', () => {
    expect(['company.ru', 'a.company.ru', 'evilcompany.ru', 'company.ru.evil.test'].map((h) => covers('company.ru', h))).toEqual([true, false, false, false])
    expect(['company.ru', 'a.company.ru', 'a.b.company.ru', 'evilcompany.ru', 'a.company.ru.evil.test'].map((h) => covers('*.company.ru', h))).toEqual([false, true, true, false, false])
    expect(domains('.company.ru')).toEqual(['*.company.ru'])
  })
  it('an entry not understood gives nothing and is told', () => {
    const broken = ['*company.ru', 'a.*.ru', '*.', '.', '**', '*.*', 'https://', 'a..ru', '-a.ru', '*.10.0.0.1', '123', 'a|b']
    for (const b of broken) {
      expect(parseSignInDomains(b), b).toEqual({ domains: [], bad: [b] })
      expect(signInAllowlist(b), b).not.toContain('*')
    }
  })
  it('every site — only when typed so', () => {
    expect(domains('*')).toEqual(['*'])
    expect(covers('*', 'any.site.test')).toBe(true)
  })
  it('no domain — nobody: never an empty list (Windows would decide by its zones)', () => {
    for (const none of ['', '  \n', '*company.ru']) {
      expect(signInAllowlist(none)).not.toBe('')
      expect(covers(none, 'company.ru')).toBe(false)
      expect(covers(none, 'intranet')).toBe(false)
    }
  })
  it('too long — cut between entries, never in the middle of one', () => {
    const list = Array.from({ length: 600 }, (_, i) => `site-${i}.company.ru`)
    const kept = domains(cleanSignInDomains(list.join(', ')))
    expect(kept.length).toBeGreaterThan(100)
    expect(kept).toEqual(list.slice(0, kept.length))
    expect(cleanSignInDomains(' a.ru,\n b.ru ')).toBe('a.ru, b.ru')
  })
})
