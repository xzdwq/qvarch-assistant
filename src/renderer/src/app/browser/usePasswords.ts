import { computed, reactive, ref, watch, type ComputedRef } from 'vue'
import type { BrowserEvents, BrowserTab, PasswordInfo, PwAnswer } from '@shared/browser'
import { hostOf } from '../../lib/browser'

export const originOf = (url?: string) => {
  try {
    return new URL(url ?? '').origin
  } catch {
    return ''
  }
}

/**
 * Saved passwords: the bar's offer to keep a login a page sent, the key in the address line (this site's logins),
 * the side panel of them all (or of one site) — shown one by one, copied, filled into the page's form, deleted; the
 * sites never offered.
 */
export function usePasswords(deps: { byId: (id?: string) => BrowserTab | undefined; curId: ComputedRef<string | undefined>; shown: () => boolean; show: () => void; hide: () => void }) {
  const passwords = ref<PasswordInfo[]>([])
  void window.qa.browser('passwords').then((l) => (passwords.value = l))
  /** A page's login sent: keep it? */
  const pwAsk = ref<BrowserEvents['pwAsk']>()
  function pwReply(a: PwAnswer): void {
    const x = pwAsk.value
    pwAsk.value = undefined
    if (x) void window.qa.browser('pwAnswer', x.askId, a)
  }
  const sitePasswords = (id?: string) => {
    const o = originOf(deps.byId(id)?.url)
    return o ? passwords.value.filter((x) => x.origin === o) : []
  }
  /** Whose passwords the panel lists: '' — all, an origin — that site's. */
  const pwSite = ref('')
  /** The panel on the passwords of a site ('' — all); on these already — hidden (the same button again). */
  function openPasswords(site = ''): void {
    if (deps.shown() && pwSite.value === site) return deps.hide()
    pwSite.value = site
    deps.show()
  }
  const pwQ = ref('')
  const pwShown = reactive<Record<string, string>>({})
  const pwList = computed(() => {
    const q = pwQ.value.trim().toLowerCase()
    return passwords.value.filter((x) => (!pwSite.value || x.origin === pwSite.value) && (!q || `${x.origin} ${x.username}`.toLowerCase().includes(q))).sort((a, b) => a.origin.localeCompare(b.origin))
  })
  const never = ref<string[]>([])
  watch(deps.shown, async (on) => on && (never.value = await window.qa.browser('neverList')))
  async function pwToggle(id: string): Promise<void> {
    if (pwShown[id] !== undefined) delete pwShown[id]
    else pwShown[id] = await window.qa.browser('pwReveal', id)
  }
  /** Copied by main (the clipboard of a window without the focus — a page of the browser has it — refuses). */
  const pwCopied = ref('')
  async function pwCopy(id: string, what: 'pass' | 'user' | 'site' = 'pass'): Promise<void> {
    const x = passwords.value.find((p) => p.id === id)
    if (what === 'pass') await window.qa.browser('pwCopy', id)
    else await window.qa.copyText(what === 'user' ? (x?.username ?? '') : (x?.origin ?? ''))
    pwCopied.value = `${id}:${what}`
    setTimeout(() => pwCopied.value === `${id}:${what}` && (pwCopied.value = ''), 1500)
  }
  function pwDel(x: PasswordInfo): void {
    if (confirm(`Удалить сохранённый пароль ${x.username || '(без логина)'} для ${hostOf(x.origin)}?`)) void window.qa.browser('pwDelete', x.id)
  }
  function pwFill(x: PasswordInfo): void {
    const id = deps.curId.value
    if (id) void window.qa.browser('pwFill', id, x.id)
  }
  /** A site offered again (out of «never»). */
  function neverRemove(origin: string): void {
    void window.qa.browser('neverRemove', origin)
    never.value = never.value.filter((x) => x !== origin)
  }
  return { passwords, pwAsk, pwReply, sitePasswords, pwSite, openPasswords, pwQ, pwShown, pwList, never, pwToggle, pwCopy, pwCopied, pwDel, pwFill, neverRemove }
}
