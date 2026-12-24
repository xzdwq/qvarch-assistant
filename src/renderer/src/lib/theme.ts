import { putThemeRoot, themeRoot, type Theme } from '@shared/theme'
import { themeChanged } from './themeSignal'

/**
 * Applies the user's theme to this window and follows its changes — the settings' and, for «as Windows», the system's
 * (the main window, the island, the folder popup). The first one is on the root already: the preload put it there.
 */
export function syncTheme(): void {
  const systemDark = matchMedia('(prefers-color-scheme: dark)')
  let theme: Theme | undefined
  let shown = ''
  const apply = () => {
    if (!theme) return
    const next = themeRoot(theme, systemDark.matches)
    // (every settings change comes here: the same look is not told again — its listeners repaint canvases)
    const key = JSON.stringify(next)
    if (key === shown) return
    shown = key
    putThemeRoot(document.documentElement, next)
    themeChanged()
  }
  const take = (s: { ui: { theme: Theme } }) => {
    theme = s.ui.theme
    apply()
  }
  void window.qa.getSettings().then(take)
  window.qa.onSettings(take)
  systemDark.addEventListener('change', apply)
}
