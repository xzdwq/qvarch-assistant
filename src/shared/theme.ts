import type { UiPrefs } from './types'
import { CONTRASTS, SCHEMES, type Contrast, type Scheme, type ShownScheme } from './contrast'

export { CONTRASTS, SCHEMES, type Contrast, type Scheme, type ShownScheme }

/**
 * The look of every window, from the user's theme settings: the scheme (dark, light, as Windows), the contrast
 * (surfaces, lines, text), the accent colour, the panels' corners and the face of the numbers. The colours live in CSS
 * (styles/colors/*.css), picked by the root's data attributes; the user's own values (accent, corners) go in as CSS
 * variables.
 */
export type Theme = UiPrefs['theme']

export const SCHEME_LABELS: Record<Scheme, string> = { dark: 'Тёмная', light: 'Светлая', system: 'Как в Windows' }
export const CONTRAST_LABELS: Record<Contrast, string> = { soft: 'Мягкий', normal: 'Обычный', high: 'Высокий' }

/** The main window's title bar, px: the page's own bar and the native min / max / close beside it are as high. */
export const TITLEBAR_HEIGHT = 32

/** A window's own colours: the canvas and the native min / max / close symbols. */
export interface WindowFrame {
  bg: string
  symbol: string
}
/**
 * The window's own colours in main (no CSS there): the canvas (the ground around the window's blocks, the title bar's
 * native buttons on it) and the native min / max / close symbols. They equal --shell and --text-2 of each scheme and
 * contrast in theme.css (tests/integrations/theme.test.ts keeps them so).
 */
export const WINDOW_FRAME: Record<ShownScheme, Record<Contrast, WindowFrame>> = {
  dark: {
    soft: { bg: '#080b0f', symbol: '#adb7c6' },
    normal: { bg: '#050709', symbol: '#bcc5d2' },
    high: { bg: '#020304', symbol: '#cfd6e0' },
  },
  light: {
    soft: { bg: '#dfe3e9', symbol: '#3c495d' },
    normal: { bg: '#e2e6ec', symbol: '#344155' },
    high: { bg: '#e4e8ed', symbol: '#253245' },
  },
}

/** A link's look in an Excel file written by the app (Excel's own hyperlink blue: the file is read in Excel's light sheet). */
export const XLSX_LINK_FONT = { color: { argb: 'FF0563C1' }, underline: true } as const

export const DEFAULT_THEME: Theme = { scheme: 'dark', contrast: 'high', accent: '#ff6b00', radius: 6, mono: true }

const HEX = /^#[0-9a-f]{6}$/i
const isOneOf = <T>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v)

/** The theme settings made valid: unknown values → the defaults (settings kept before the schemes — dark), the corners within 0..14 px. */
export function cleanTheme(t: Partial<Theme> | undefined): Theme {
  const r = Number(t?.radius)
  return {
    scheme: isOneOf(SCHEMES, t?.scheme) ? t.scheme : DEFAULT_THEME.scheme,
    contrast: isOneOf(CONTRASTS, t?.contrast) ? t.contrast : DEFAULT_THEME.contrast,
    accent: typeof t?.accent === 'string' && HEX.test(t.accent) ? t.accent.toLowerCase() : DEFAULT_THEME.accent,
    radius: Number.isFinite(r) ? Math.min(14, Math.max(0, Math.round(r))) : DEFAULT_THEME.radius,
    mono: t?.mono ?? DEFAULT_THEME.mono,
  }
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
/** Relative luminance 0..1 (sRGB). */
function lum([r, g, b]: number[]): number {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** The scheme shown for the picked one; `systemDark` — Windows' own apps are dark now. */
export const shownScheme = (scheme: Scheme, systemDark: boolean): ShownScheme => (scheme === 'system' ? (systemDark ? 'dark' : 'light') : scheme)

/** What main draws a window with: the scheme shown and the window's own colours in it. */
export interface WindowLook extends WindowFrame {
  scheme: ShownScheme
}
export function windowLook(theme: Partial<Theme> | undefined, systemDark: boolean): WindowLook {
  const t = cleanTheme(theme)
  const scheme = shownScheme(t.scheme, systemDark)
  return { scheme, ...WINDOW_FRAME[scheme][t.contrast] }
}

/** What a window's root element gets from the theme: its data attributes (styles/colors/*.css pick by them) and CSS variables. */
export interface ThemeRoot {
  /** `data-scheme`, `data-contrast`, `data-accent-tone` (the accent itself: a light or a dark one), `data-digits`. */
  data: { scheme: ShownScheme; contrast: Contrast; accentTone: 'light' | 'dark'; digits: 'mono' | 'ui' }
  vars: Record<`--${string}`, string>
}

/** The theme as the root element takes it. */
export function themeRoot(theme: Partial<Theme> | undefined, systemDark: boolean): ThemeRoot {
  const t = cleanTheme(theme)
  const a = rgb(t.accent)
  return {
    data: { scheme: shownScheme(t.scheme, systemDark), contrast: t.contrast, accentTone: lum(a) > 0.35 ? 'light' : 'dark', digits: t.mono ? 'mono' : 'ui' },
    vars: {
      '--accent': t.accent,
      '--accent-rgb': a.join(' '),
      '--r3': `${t.radius}px`,
      '--r2': `${Math.round(t.radius / 2)}px`,
      '--r1': `${Math.round(t.radius / 3)}px`,
    },
  }
}

/** The theme put on a window's root element (by the preload before the first paint, by the page on every change). */
export function putThemeRoot(root: { dataset: Record<string, string | undefined>; style: { setProperty(name: string, value: string): void } }, theme: ThemeRoot): void {
  Object.assign(root.dataset, theme.data)
  for (const [name, value] of Object.entries(theme.vars)) root.style.setProperty(name, value)
}
