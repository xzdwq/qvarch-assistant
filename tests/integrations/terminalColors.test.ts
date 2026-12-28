import { describe, expect, it } from 'vitest'
import { CONTRASTS, SCHEMES, type ShownScheme } from '../../src/shared/theme'
import { colorVars, resolved } from './themeCss'

const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].flatMap((n) => [`--ansi-${n}`, `--ansi-bright-${n}`])
const SHOWN = SCHEMES.filter((s): s is ShownScheme => s !== 'system')

/** The relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrastOf(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe("the terminal's colours", () => {
  it('are written as xterm reads them: a hex, a see-through one — rgba() with commas (else it silently takes its own)', () => {
    for (const scheme of SHOWN)
      for (const contrast of CONTRASTS) {
        const vars = colorVars(scheme, contrast)
        for (const name of ['--bg', '--text', '--term-match', '--term-match-current', ...NAMES]) expect(resolved(vars, name), `${scheme} ${contrast} ${name}`).toMatch(/^#[0-9a-f]{6}$/i)
        expect(resolved(vars, '--ansi-selection'), scheme).toMatch(/^rgba\(\d{1,3}, \d{1,3}, \d{1,3}, 0?\.\d+\)$/)
      }
  })

  it('all sixteen are read on the light terminal (4.5:1)', () => {
    for (const contrast of CONTRASTS) {
      const vars = colorVars('light', contrast)
      for (const name of NAMES) expect(contrastOf(resolved(vars, name), resolved(vars, '--bg')), `${contrast} ${name}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
