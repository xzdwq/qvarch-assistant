import { describe, expect, it } from 'vitest'
import { cutText } from '../../src/shared/cutText'
import { switchedArgs, genDefaults, genToExpr } from '../../src/shared/gen'
import { clampNum, isRecord } from '../../src/shared/guards'
import { escapeHtml, escapeText } from '../../src/shared/html'
import { shortId, stampedId } from '../../src/shared/id'
import { clockText, durationText, minSecText, pad2 } from '../../src/shared/timeText'
import { baseDomain, urlHost, urlHostname, urlOrigin, webOrigin } from '../../src/shared/url'

describe('times and durations in words', () => {
  it('a clock: hours and minutes, with seconds when asked', () => {
    const t = new Date(2026, 0, 2, 9, 5, 7).getTime()
    expect(clockText(t)).toBe('09:05')
    expect(clockText(t, { seconds: true })).toBe('09:05:07')
    expect(clockText(new Date(2026, 0, 2, 0, 0, 0).getTime())).toBe('00:00')
    expect(pad2(5)).toBe('05')
    expect(pad2(12)).toBe('12')
    expect(minSecText(75)).toBe('1:15')
    expect(minSecText(9.9)).toBe('0:09')
  })
  it('a run’s duration: ms below a second, seconds with the places asked, minutes when asked', () => {
    expect(durationText(undefined)).toBe('')
    expect(durationText(820.4)).toBe('820 мс')
    expect(durationText(1500)).toBe('1.5 с')
    expect(durationText(1234, { places: 2 })).toBe('1.23 с')
    expect(durationText(125_000)).toBe('125.0 с')
    expect(durationText(125_000, { minutes: true })).toBe('2 мин 5 с')
    expect(durationText(59_000, { minutes: true })).toBe('59.0 с')
  })
})

describe('short texts', () => {
  it('cut at n characters with «…», a short one as it is', () => {
    expect(cutText('abcdef', 3)).toBe('abc…')
    expect(cutText('abc', 3)).toBe('abc')
  })
})

describe('parts of an address', () => {
  it('host keeps the port, hostname does not; no address — the fallback', () => {
    expect(urlHost('https://A.example:8080/x')).toBe('a.example:8080')
    expect(urlHostname('https://A.example:8080/x')).toBe('a.example')
    expect(urlHost('not a url')).toBe('')
    expect(urlHost('not a url', 'not a url')).toBe('not a url')
    expect(urlHostname('nope')).toBe('')
  })
  it('origins: any scheme, web only', () => {
    expect(urlOrigin('https://a.example/x?y')).toBe('https://a.example')
    expect(urlOrigin('')).toBe('')
    expect(webOrigin('https://a.example/x')).toBe('https://a.example')
    expect(webOrigin('android://x@com.app/')).toBe('')
    expect(webOrigin('nope')).toBe('')
  })
  it('the site of a host: its last two labels', () => {
    expect(baseDomain('cdn.a.example')).toBe('a.example')
    expect(baseDomain('localhost')).toBe('localhost')
  })
})

describe('guards', () => {
  it('a record is an object, not null, not an array', () => {
    expect(isRecord({})).toBe(true)
    expect(isRecord([])).toBe(false)
    expect(isRecord(null)).toBe(false)
    expect(isRecord('x')).toBe(false)
  })
  it('a number clamped, anything else — the default', () => {
    expect(clampNum(5, 0, 3, 1)).toBe(3)
    expect(clampNum(-1, 0, 3, 1)).toBe(0)
    expect(clampNum(Number.NaN, 0, 3, 1)).toBe(1)
    expect(clampNum('2', 0, 3, 1)).toBe(1)
  })
})

describe('text into HTML', () => {
  it('escapes markup and both quotes; element text keeps quotes', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
    expect(escapeText(`<b>"q" & 'q'</b>`)).toBe(`&lt;b&gt;"q" &amp; 'q'&lt;/b&gt;`)
  })
})

describe('short ids', () => {
  it('letters and digits of the length asked at most; stamped ones longer', () => {
    expect(shortId()).toMatch(/^[a-z0-9]{1,8}$/)
    expect(shortId(3)).toMatch(/^[a-z0-9]{1,3}$/)
    expect(stampedId()).toMatch(/^[a-z0-9]{5,12}$/)
  })
})

describe('switching a value’s generator', () => {
  it('to code — the expression; from code or to another — defaults; the same — kept', () => {
    const text = { id: 'text', args: ['5'] }
    expect(switchedArgs(text, 'code')).toEqual([genToExpr('text', ['5'])])
    expect(switchedArgs(text, 'code', 'gen.x()')).toEqual(['gen.x()'])
    expect(switchedArgs(text, 'text')).toEqual(['5'])
    expect(switchedArgs(text, 'uuid')).toEqual(genDefaults('uuid'))
    expect(switchedArgs({ id: 'code', args: ['1 + 1'] }, 'text')).toEqual(genDefaults('text'))
    expect(switchedArgs({ id: 'code', args: ['1 + 1'] }, 'code', '1 + 1')).toEqual(['1 + 1'])
  })
})
