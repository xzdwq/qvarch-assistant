import { describe, expect, it } from 'vitest'
import { hasSwitchLine, parseSwitches, SWITCH_PRESETS, switchesKey, withSwitchLine } from '../../src/shared/browser/chromeSwitches'

describe("Chromium's switches from the settings' lines", () => {
  it('names with or without dashes, values cut at the first «=», comments and empty lines skipped', () => {
    const { switches, bad } = parseSwitches('# GPU\n--disable-gpu\n\nin-process-gpu  --js-flags=--max-old-space-size=4096\n')
    expect(switches).toEqual([
      { name: 'disable-gpu', value: '' },
      { name: 'in-process-gpu', value: '' },
      { name: 'js-flags', value: '--max-old-space-size=4096' },
    ])
    expect(bad).toEqual([])
  })
  it('list switches add up (no repeats); a plain one repeated — the last value', () => {
    const { switches } = parseSwitches('--enable-features=A,B\n--enable-features=B,C\n--lang=en\n--lang=ru')
    expect(switches).toEqual([
      { name: 'enable-features', value: 'A,B,C' },
      { name: 'lang', value: 'ru' },
    ])
  })
  it('tokens that are not switches are told, not applied', () => {
    const { switches, bad } = parseSwitches('--ok\n"quoted" --=x ---three')
    expect(switches).toEqual([{ name: 'ok', value: '' }])
    expect(bad).toEqual(['"quoted"', '--=x', '---three'])
  })
  it('the same switches written another way — the same key (restart told only for a real change)', () => {
    expect(switchesKey('--b\n--a')).toBe(switchesKey('a b\n# note'))
    expect(switchesKey('--a')).not.toBe(switchesKey('--a=1'))
    expect(switchesKey('')).toBe('')
  })
  it("a preset's line put in and taken out, the rest kept", () => {
    const text = withSwitchLine('--x\n\n', '--disable-gpu', true)
    expect(text).toBe('--x\n--disable-gpu')
    expect(hasSwitchLine(text, '--disable-gpu')).toBe(true)
    expect(withSwitchLine(text, '--disable-gpu', false)).toBe('--x')
    expect(withSwitchLine(text, '--disable-gpu', true)).toBe('--x\n--disable-gpu')
  })
  it('every preset is one valid switch', () => {
    for (const p of SWITCH_PRESETS) {
      const r = parseSwitches(p.line)
      expect(r.bad, p.line).toEqual([])
      expect(r.switches, p.line).toHaveLength(1)
    }
  })
})
