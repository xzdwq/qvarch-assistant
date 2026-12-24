import { readonly, shallowRef } from 'vue'

const version = shallowRef(0)

/**
 * The theme of this window as a signal: grows each time another theme is on the root (its attributes and variables
 * already set, so the colours read then are the new ones). For what draws with colours in JavaScript:
 * - `cssColor` / `cssHex` / `cssPalette` read it — a `computed` or a template with them follows the theme by itself;
 * - what paints by hand (a canvas, the terminal, a library's own theme): `watch(themeVersion, repaint)`.
 */
export const themeVersion = readonly(version)

/** Is the dark scheme on the root now (follows the theme in a `computed` and a `watch`). */
export function darkScheme(): boolean {
  void version.value
  return document.documentElement.dataset.scheme !== 'light'
}

/** Another theme is on the root (lib/theme.ts only). */
export function themeChanged(): void {
  version.value++
}
