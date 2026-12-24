/**
 * The colours of the page the browser shows after an OAuth sign-in (no app CSS there; it opens in the person's own
 * browser, so it follows the system's scheme, not the app's).
 */
const PAGE_BG = 'light-dark(#f1f3f6, #11131a)'
const PAGE_TEXT = 'light-dark(#1b2739, #e2e8f0)'

/** The page the browser shows after a sign-in (the outcome in words; `text` is already HTML-safe). */
export function signInOutcomePage(title: string, text: string): string {
  return `<!doctype html><meta charset="utf-8"><title>Qvarch</title><body style="color-scheme:light dark;font:16px system-ui;background:${PAGE_BG};color:${PAGE_TEXT};display:grid;place-items:center;height:90vh"><div><h2>${title}</h2><p>${text}</p></div>`
}
