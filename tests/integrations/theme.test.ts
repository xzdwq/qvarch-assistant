import { describe, expect, it } from 'vitest'
import { cleanTheme, CONTRASTS, DEFAULT_THEME, putThemeRoot, SCHEMES, shownScheme, themeRoot, WINDOW_FRAME, windowLook, type ShownScheme } from '../../src/shared/theme'
import { DEFAULT_UI, mergeUi } from '../../src/shared/ui'
import { colorVars } from './themeCss'

const SHOWN = Object.keys(WINDOW_FRAME) as ShownScheme[]

describe('theme', () => {
  it("the window's frame colours equal the scheme's and contrast's --shell / --text-2 in theme.css", () => {
    for (const scheme of SHOWN)
      for (const contrast of CONTRASTS) {
        const vars = colorVars(scheme, contrast)
        expect({ bg: vars['--shell'], symbol: vars['--text-2'] }, `${scheme} ${contrast}`).toEqual(WINDOW_FRAME[scheme][contrast])
      }
    expect(windowLook({ ...DEFAULT_THEME, contrast: 'normal' }, false)).toEqual({ scheme: 'dark', bg: '#050709', symbol: '#bcc5d2' })
  })

  it('settings kept before the schemes stay dark, whatever Windows shows', () => {
    const { scheme: _none, ...kept } = DEFAULT_THEME
    expect(cleanTheme(kept).scheme).toBe('dark')
    expect(mergeUi({ ...DEFAULT_UI, theme: kept as typeof DEFAULT_THEME }).theme.scheme).toBe('dark')
    expect(themeRoot(kept, false).data.scheme).toBe('dark')
    expect(windowLook(undefined, false).scheme).toBe('dark')
  })

  it('a picked scheme is kept with the rest of the theme; «as Windows» shows the system one', () => {
    for (const scheme of SCHEMES) expect(mergeUi(DEFAULT_UI, { theme: { scheme } }).theme).toEqual({ ...DEFAULT_THEME, scheme })
    expect(SCHEMES.map((s) => shownScheme(s, true))).toEqual(['dark', 'light', 'dark'])
    expect(SCHEMES.map((s) => shownScheme(s, false))).toEqual(['dark', 'light', 'light'])
  })

  it('cleans unknown values to the defaults', () => {
    expect(cleanTheme(undefined)).toEqual(DEFAULT_THEME)
    expect(cleanTheme({ scheme: 'sepia' as never, contrast: 'loud' as never, accent: 'red', radius: 99, mono: false })).toEqual({ ...DEFAULT_THEME, radius: 14, mono: false })
    expect(cleanTheme({ contrast: 'soft', accent: '#ABCDEF', radius: 3.6 })).toMatchObject({ contrast: 'soft', accent: '#abcdef', radius: 4 })
  })

  it('the root gets the scheme, the contrast, the tone on the accent, the digits face and the user values', () => {
    const root = themeRoot({ scheme: 'system', contrast: 'soft', accent: '#ff6b00', radius: 6, mono: true }, false)
    expect(root).toEqual({
      data: { scheme: 'light', contrast: 'soft', accentTone: 'dark', digits: 'mono' },
      vars: { '--accent': '#ff6b00', '--accent-rgb': '255 107 0', '--r3': '6px', '--r2': '3px', '--r1': '2px' },
    })
    expect(themeRoot({ accent: '#448aff', mono: false }, false).data).toEqual({ scheme: 'dark', contrast: 'high', accentTone: 'dark', digits: 'ui' })
    expect(themeRoot({ accent: '#18ffff' }, true).data.accentTone).toBe('light')
    const style: Record<string, string> = {}
    const el = { dataset: {} as Record<string, string | undefined>, style: { setProperty: (n: string, v: string) => void (style[n] = v) } }
    putThemeRoot(el, root)
    expect({ data: el.dataset, vars: style }).toEqual(root)
  })
})
