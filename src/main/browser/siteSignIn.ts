import { app, BrowserWindow, type Session, type WebContents } from 'electron'
import { parseSignInDomains, signInAllowlist } from '../../shared/browser/signInDomains'
import { windowLook, type WindowLook } from '../../shared/theme'

/**
 * The Windows sign-in given to the sites by itself (NTLM / Negotiate): only to the domains listed in the settings, from
 * now on. Chromium keeps one list for the whole process, so every session of the app goes by it. A domain taken out
 * (`before` — the list so far): the connections already signed in are closed, or they would go on.
 */
export function allowSignIn(ses: Session, domains: string, before = domains): void {
  ses.allowNTLMCredentialsForDomains(signInAllowlist(domains))
  const now = new Set(parseSignInDomains(domains).domains)
  if (parseSignInDomains(before).domains.some((d) => !now.has(d))) void ses.closeAllConnections().catch(() => undefined)
}

type Login = { user: string; pass: string }

/**
 * A site asks to sign in where the section has no tab for its dialog — a note's browser, a popup: asked in a small
 * window over that one (`isTab` — the section's own pages: asked there). A page not on the screen (a run's, a
 * measurement's) asks no one. `look` — the app's theme at the moment of asking.
 */
export function askSignInOutsideTabs(ses: Session, isTab: (wc: WebContents) => boolean, look: () => WindowLook = () => windowLook(undefined, true)): void {
  /** The questions on the screen: a page's requests asking the same get one answer. */
  const asking = new Map<string, Promise<Login | undefined>>()
  /** Refused by the person: not asked again till the page is opened anew (a page polling would ask for ever). */
  const refused = new Set<string>()
  app.on('login', (e, wc, _details, info, cb) => {
    if (info.isProxy || !wc || wc.session !== ses || isTab(wc)) return
    const owner = BrowserWindow.fromWebContents(wc.hostWebContents ?? wc)
    const key = `${wc.id} ${info.host}:${info.port} ${info.realm}`
    if (!owner?.isVisible() || refused.has(key)) return
    e.preventDefault()
    const answer = asking.get(key) ?? askLogin(owner, wc, info, look())
    asking.set(key, answer)
    void answer.then((l) => {
      if (l) cb(l.user, l.pass)
      else cb()
      // (the first of those waiting: the rest find it done)
      if (!asking.delete(key) || l || wc.isDestroyed()) return
      refused.add(key)
      const anew = (d: { isMainFrame: boolean; isSameDocument: boolean }) => {
        if (!d.isMainFrame || d.isSameDocument) return
        refused.delete(key)
        wc.off('did-start-navigation', anew)
      }
      wc.on('did-start-navigation', anew)
      wc.once('destroyed', () => refused.delete(key))
    })
  })
}

/** The question's window: the login and the password, or none (cancelled, closed, its page gone). */
async function askLogin(owner: BrowserWindow, page: WebContents, info: { host: string; realm: string }, look: WindowLook): Promise<Login | undefined> {
  const win = new BrowserWindow({
    parent: owner,
    width: 380,
    height: 250,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: `Вход: ${info.host}`,
    backgroundColor: look.bg,
    webPreferences: { partition: 'site-sign-in', sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  win.setMenu(null)
  const close = () => !win.isDestroyed() && win.close()
  page.once('destroyed', close)
  const closed = new Promise<undefined>((done) => win.once('closed', () => done(undefined)))
  const answered = win
    .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loginPage(look))}`)
    .then(() => win.webContents.executeJavaScript(`ask(${JSON.stringify({ host: info.host, realm: info.realm })})`) as Promise<Login | null>)
    .then((l) => l ?? undefined)
    .catch(() => undefined)
  try {
    return await Promise.race([answered, closed])
  } finally {
    if (!page.isDestroyed()) page.off('destroyed', close)
    close()
  }
}

/** The window's own page (no app CSS there): the site's words are put as text, never as markup. */
export const loginPage = (look: WindowLook) => `<!doctype html><meta charset="utf-8"><title>Вход</title>
<style>
:root{color-scheme:${look.scheme}}
body{margin:0;padding:16px;font:13px system-ui;background:${look.bg};color:${look.symbol}}
form,label{display:flex;flex-direction:column;gap:5px}
form{gap:10px}
p{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
input{font:inherit;padding:5px 8px}
div{display:flex;gap:8px}
button{font:inherit;height:28px;padding:0 12px}
</style>
<form><p id="site"></p><p id="realm"></p>
<label>Логин<input id="user" autofocus spellcheck="false"></label>
<label>Пароль<input id="pass" type="password"></label>
<div><button>Войти</button><button type="button" id="no">Отмена</button></div></form>
<script>
const at = (id) => document.getElementById(id)
const ask = (o) => new Promise((done) => {
  at('site').textContent = 'Вход: ' + o.host
  at('realm').textContent = o.realm
  at('realm').hidden = !o.realm
  document.title = 'Вход: ' + o.host
  document.forms[0].onsubmit = (e) => { e.preventDefault(); done({ user: at('user').value, pass: at('pass').value }) }
  at('no').onclick = () => done(null)
  onkeydown = (e) => { if (e.key === 'Escape') done(null) }
  at('user').focus()
})
</script>`
