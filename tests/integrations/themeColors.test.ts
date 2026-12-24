import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONTRASTS } from '../../src/shared/theme'
import { colorVars, DARK_VARS, LIGHT_VARS, resolved } from './themeCss'

/**
 * Colours that go into the user's data (a picked swatch is kept as its hex, or compared with the kept one): the same
 * in both schemes — else the same pick made in the light would store another colour.
 */
const KEPT_IN_DATA = /^--(kind-|new-kind-|new-watch-|note-mark-|board-|sign-ink-|accent-choice-|tablet-pad-ink$)/
/** The same in both schemes for another reason: by the paper, over a picture, over a fill, the user's own value, seen on both grounds. */
const SAME_ON_PURPOSE = /^--(paper-fibre-|image-tool-|veil$|veil-dark$|site-canvas$|on-solid$|on-chip$|accent$|accent-rgb$|release-rail-trunk$|report-task-none$|report-series-rest$|daystrip-past-line$|swatch-wheel$)/
/** Read by `cssHex`, but only drawn with. */
const HEX_ONLY_DRAWN = /^--(audio-transcribing$|orb-|paper-fibre-)/

/** The interface's sources (the window's and the notebook's). */
function sources(ext: RegExp, dir = ''): Array<{ file: string; text: string }> {
  const roots = dir ? [dir] : [resolve('src/renderer/src'), resolve('src/notebook')]
  return roots.flatMap((root) =>
    readdirSync(root, { withFileTypes: true }).flatMap((e) => {
      const file = join(root, e.name)
      return e.isDirectory() ? sources(ext, file) : ext.test(e.name) ? [{ file, text: readFileSync(file, 'utf8') }] : []
    }),
  )
}

/** `#rgb` / `#rrggbb` as numbers. */
const channels = (hex: string) => (hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : [1, 3, 5].map((i) => hex.slice(i, i + 2))).map((c) => parseInt(c, 16))
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrastOf(a: number[], b: number[]): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** `part` of a colour laid over another. */
const over = (top: number[], part: number, under: number[]) => under.map((u, i) => top[i] * part + u * (1 - part))

describe('the light scheme of the colours', () => {
  it('colours kept in the user data are the same in both schemes', () => {
    expect([...LIGHT_VARS].filter((v) => KEPT_IN_DATA.test(v))).toEqual([])
    // (the list itself is alive: each of its families is there)
    for (const family of ['--kind-task', '--new-kind-1', '--new-watch-1', '--note-mark-1', '--board-marker-1', '--sign-ink-1', '--accent-choice-orange', '--tablet-pad-ink']) expect(DARK_VARS).toHaveProperty(family)
  })

  it('a palette read as hex is either kept the same or known to be only drawn', () => {
    const read = sources(/\.(vue|ts)$/).flatMap(({ text }) => [...text.matchAll(/css(?:Hex|Palette)\(([^\n]*)/g)].flatMap((m) => m[1].match(/--[a-z][\w-]*/g) ?? []))
    expect(read.length).toBeGreaterThan(5)
    // (a prefix of numbered ones stands for all of them)
    expect(read.filter((v) => !KEPT_IN_DATA.test(v) && !KEPT_IN_DATA.test(`${v}-`) && !HEX_ONLY_DRAWN.test(v))).toEqual([])
  })

  it('every colour of the dark look has its light value or is the same on purpose', () => {
    const literal = Object.entries(DARK_VARS).filter(([, v]) => /#[0-9a-f]{3,8}\b|\brgba?\(\s*\d/i.test(v))
    expect(literal.length).toBeGreaterThan(150)
    expect(literal.map(([n]) => n).filter((n) => !LIGHT_VARS.has(n) && !KEPT_IN_DATA.test(n) && !SAME_ON_PURPOSE.test(n))).toEqual([])
  })

  it('no light value without a dark one (a name mistyped)', () => {
    expect([...LIGHT_VARS].filter((v) => !(v in DARK_VARS) && !['--ink-cap', '--edge-cap'].includes(v))).toEqual([])
  })

  it('words keep 4.5:1 on every light surface, the washed ones included, and stay a ladder', () => {
    for (const contrast of CONTRASTS) {
      const vars = colorVars('light', contrast)
      const at = (name: string) => channels(resolved(vars, name))
      const wash = at('--wash')
      const grounds = [
        ...['--shell', '--bg', '--panel', '--panel-2', '--panel-3', '--field-bg', '--hover', '--pop'].map(at),
        over(wash, 0.14, at('--panel')),
        over(wash, 0.1, at('--panel-2')),
        over(wash, 0.08, at('--panel-3')),
      ]
      const worst = (name: string) => Math.min(...grounds.map((g) => contrastOf(at(name), g)))
      const ladder = ['--text-hi', '--text', '--text-2', '--muted', '--dim'].map(worst)
      for (const w of ladder) expect(w, `${contrast}: ${ladder.map((x) => x.toFixed(2)).join(' ')}`).toBeGreaterThanOrEqual(4.5)
      for (let i = 1; i < ladder.length; i++) expect(ladder[i - 1] / ladder[i], `${contrast}, step ${i}`).toBeGreaterThan(1.05)
      // an edge that means something: a field's
      expect(contrastOf(at('--line-control'), at('--panel')), contrast).toBeGreaterThanOrEqual(3)
      // the signals' words, the terminal's colours — on the darkest ground
      for (const name of ['--up-fg', '--down-fg', '--warn-fg', '--info-fg', '--ansi-red', '--ansi-green', '--ansi-yellow', '--ansi-blue', '--ansi-magenta', '--ansi-cyan', '--ansi-white'])
        expect(contrastOf(at(name), at('--shell')), `${contrast} ${name}`).toBeGreaterThanOrEqual(4.5)
      // words on the signals' fills
      for (const [word, fill] of [['--on-down', '--down'], ['--on-info', '--info'], ['--on-up', '--up'], ['--on-warn', '--warn'], ['--on-solid', '--stop']])
        expect(contrastOf(at(word), at(fill)), `${contrast} ${word}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('code keeps 4.5:1 in both schemes: in a field, in a fence of a note', () => {
    for (const scheme of ['dark', 'light'] as const)
      for (const contrast of CONTRASTS) {
        const vars = colorVars(scheme, contrast)
        const at = (name: string) => channels(resolved(vars, name))
        // (a fence and the active line are a faint wash over their surface)
        const wash = scheme === 'dark' ? [255, 255, 255] : at('--wash')
        const grounds = ['--field-bg', '--bg', '--panel'].map((g) => over(wash, 0.045, at(g)))
        const words = Object.keys(DARK_VARS).filter((v) => v.startsWith('--syntax-'))
        expect(words.length).toBeGreaterThan(10)
        for (const w of words) for (const g of grounds) expect(contrastOf(at(w), g), `${scheme} ${contrast} ${w}`).toBeGreaterThanOrEqual(4.5)
      }
  })

  it("the app's scheme is never forced on the sites (nativeTheme.themeSource)", () => {
    expect(sources(/\.ts$/, resolve('src/main')).filter(({ text }) => /themeSource\s*=[^=]/.test(text))).toEqual([])
  })
})

/**
 * White and black written into the markup show in one scheme only. On since the day `--color-white` leaves
 * tailwind.css (while it is there, the markup is still being moved to `wash` / `shade` / `veil` / `on-…`).
 */
const WHITE_IS_GONE = !/--color-(white|black)\s*:/.test(readFileSync(resolve('src/renderer/src/styles/tailwind.css'), 'utf8'))
describe.runIf(WHITE_IS_GONE)('no colour of one scheme in the markup', () => {
  it('no white / black utilities', () => {
    const found = sources(/\.(vue|ts|css)$/).flatMap(({ file, text }) => (text.match(/\btw:[^\s"'`]*-(?:white|black)(?:\/[\d.[\]%]+)?(?=[\s"'`])/g) ?? []).map((c) => `${file}: ${c}`))
    expect(found).toEqual([])
  })
  it('no white / black rgb() outside the colour files', () => {
    const found = sources(/\.(vue|css)$/)
      .filter(({ file }) => !/[\\/]styles[\\/]colors[\\/]|[\\/]lib[\\/]base\.css$/.test(file))
      .flatMap(({ file, text }) => (text.match(/(?<![a-z])rgba?\(\s*(?:255[,\s_]+255[,\s_]+255|0[,\s_]+0[,\s_]+0)\b[^)]*\)/g) ?? []).map((c) => `${file}: ${c}`))
    expect(found).toEqual([])
  })
})
