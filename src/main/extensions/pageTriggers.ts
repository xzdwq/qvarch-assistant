/// <reference lib="dom" />

/** Where a button stands by its element. */
type ButtonPlace = 'inside' | 'start' | 'before' | 'after'
interface ButtonSpec {
  text?: string
  title?: string
  place?: ButtonPlace
}
type Stop = () => void

/**
 * What an extension's page script reacts to on a site: the page opened (a new address without a reload too), elements
 * appearing, a value changing, a button of its own beside any element. Runs in the site's own world — sent there as
 * its text (`toString`): it must use nothing from outside itself. `link` — the script's link to its extension;
 * `console` — where its handlers' errors go.
 */
export function pageTriggers<L extends object>(link: L, console: Pick<Console, 'error'> = window.console) {
  /** The page's changes are looked at this often at most. */
  const LOOK_MS = 30
  /** A button taken away by the site is put back; again and again — later each time, up to this. */
  const BACK_MAX_MS = 5000
  /** A button standing this long is settled: the next loss is put back at once. */
  const SETTLED_MS = 10_000
  /** An element gone from the page this long is forgotten. */
  const FORGET_MS = 60_000
  /** How long a button shows how its work ended. */
  const SAID_MS = 1800
  /** The page's events that must not reach the element under a button. */
  const KEPT_EVENTS = ['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'keyup']
  const CSS = `:host { display: inline-flex; vertical-align: middle; margin: 0 4px; }
    button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; max-width: 100%; padding: 1px 7px; border: 1px solid currentColor; border-radius: 5px; font-size: 12px; line-height: 18px; white-space: nowrap; cursor: pointer; opacity: .75; }
    button:hover, button:focus-visible { opacity: 1; }
    button:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
    button:disabled { cursor: progress; opacity: .45; }`

  const looks = new Set<() => void>()
  let watching = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const safely = (what: string, fn: () => unknown): void => {
    const fail = (e: unknown) => console.error(`[расширение] ${what}:`, e)
    try {
      const r = fn()
      if (r instanceof Promise) r.catch(fail)
    } catch (e) {
      fail(e)
    }
  }
  const lookSoon = (ms = LOOK_MS): void => {
    timer ??= setTimeout(() => {
      timer = undefined
      for (const look of [...looks]) look()
    }, ms)
  }
  const observer = new MutationObserver(() => lookSoon())
  /** The page followed while anything looks at it; its attributes and texts — only while a value is watched. */
  const follow = (): void => {
    observer.disconnect()
    if (looks.size) observer.observe(document, { childList: true, subtree: true, ...(watching ? { attributes: true, characterData: true } : {}) })
  }
  const lookAt = (look: () => void): Stop => {
    looks.add(look)
    follow()
    look()
    return () => {
      looks.delete(look)
      follow()
    }
  }

  /** `fn(url)` — now and at every new address of the page. */
  const onOpen = (fn: (url: string) => unknown): Stop => {
    let was = ''
    const check = () => {
      if (location.href === was) return
      was = location.href
      safely('qa.onOpen', () => fn(was))
    }
    const nav = (window as unknown as { navigation?: EventTarget }).navigation
    nav?.addEventListener('currententrychange', check)
    window.addEventListener('popstate', check)
    check()
    return () => {
      nav?.removeEventListener('currententrychange', check)
      window.removeEventListener('popstate', check)
    }
  }

  /** `fn(el)` — once for every element of the selector, there now or coming later. */
  const each = (selector: string, fn: (el: Element) => unknown): Stop => {
    const seen = new WeakSet<Element>()
    return lookAt(() => {
      for (const el of document.querySelectorAll(selector)) {
        if (seen.has(el)) continue
        seen.add(el)
        safely(`qa.each «${selector}»`, () => fn(el))
      }
    })
  }

  /** `fn(el, now, was)` — what `read` gives of an element changed (its first value is no change). */
  const watch = (selector: string, read: (el: Element) => unknown, fn: (el: Element, now: unknown, was: unknown) => unknown): Stop => {
    const values = new WeakMap<Element, unknown>()
    watching++
    const stop = lookAt(() => {
      for (const el of document.querySelectorAll(selector)) {
        safely(`qa.watch «${selector}»`, () => {
          const now = read(el)
          const known = values.has(el)
          const was = values.get(el)
          values.set(el, now)
          return known && !Object.is(now, was) ? fn(el, now, was) : undefined
        })
      }
    })
    return () => {
      watching--
      stop()
    }
  }

  const PLACES: Record<ButtonPlace, (el: Element, host: Element) => void> = {
    inside: (el, host) => el.append(host),
    start: (el, host) => el.prepend(host),
    before: (el, host) => el.before(host),
    after: (el, host) => el.after(host),
  }
  /** What marks a button's host: buttons of one element (of other extensions too) stand in a row. */
  const HOST = 'data-qa-button'
  /** Whether a host stands next to its element, others' hosts between them at most. */
  const nextTo = (el: Element, host: Element, step: 'nextSibling' | 'previousSibling'): boolean => {
    let n: Node | null = el[step]
    while (n && n !== host && n instanceof Element && n.hasAttribute(HOST)) n = n[step]
    return n === host
  }
  /** Whether a host is where its place says (the site may have moved the element away from it). */
  const STANDS: Record<ButtonPlace, (el: Element, host: Element) => boolean> = {
    inside: (el, host) => host.parentNode === el,
    start: (el, host) => host.parentNode === el,
    before: (el, host) => nextTo(el, host, 'previousSibling'),
    after: (el, host) => nextTo(el, host, 'nextSibling'),
  }
  /** A button beside an element; `fn(el)` — at a person's press (a text it returns is shown as done). */
  const button = (el: Element, spec: ButtonSpec, fn: (el: Element) => unknown): Stop => {
    const text = String(spec?.text ?? '+')
    const title = String(spec?.title ?? '')
    const place: ButtonPlace = Object.hasOwn(PLACES, spec?.place ?? '') ? spec.place! : 'inside'
    const host = document.createElement('span')
    host.setAttribute(HOST, '')
    const b = document.createElement('button')
    b.type = 'button'
    const say = (t: string, hint: string) => {
      b.textContent = t
      b.title = hint
    }
    say(text, title)
    // (a tree of its own: the site's styles do not reach it; a constructed sheet passes a strict policy)
    const root = host.attachShadow({ mode: 'open' })
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(CSS)
    root.adoptedStyleSheets = [sheet]
    root.append(b)
    let back: ReturnType<typeof setTimeout> | undefined
    const ended = (t: string, hint: string) => {
      b.disabled = false
      say(t, hint)
      clearTimeout(back)
      back = setTimeout(() => say(text, title), SAID_MS)
    }
    const press = async () => {
      clearTimeout(back)
      say(text, title)
      b.disabled = true
      try {
        const r = await fn(el)
        ended(typeof r === 'string' && r ? r : 'Готово', title)
      } catch (e) {
        console.error(`[расширение] кнопка «${text}»:`, e)
        ended('Ошибка', e instanceof Error ? e.message : String(e))
      }
    }
    // (a press made by the site's scripts is not a person's)
    b.addEventListener('click', (e) => void (e.isTrusted && !b.disabled && press()))
    for (const type of KEPT_EVENTS)
      host.addEventListener(type, (e) => {
        e.stopPropagation()
        // (the element under it may be a link)
        if (type === 'click') e.preventDefault()
      })

    let putAt = 0
    let losses = 0
    let goneAt = 0
    const stop = lookAt(() => {
      const now = Date.now()
      if (!el.isConnected) {
        // (a button beside it would stay and act on what is no more)
        host.remove()
        goneAt ||= now
        if (now - goneAt > FORGET_MS) stop()
        return
      }
      goneAt = 0
      if (STANDS[place](el, host)) return
      if (now - putAt > SETTLED_MS) losses = 0
      const wait = losses ? Math.min(BACK_MAX_MS, LOOK_MS * 2 ** losses) - (now - putAt) : 0
      if (wait > 0) return void setTimeout(() => lookSoon(), wait)
      losses++
      putAt = now
      PLACES[place](el, host)
    })
    return () => {
      stop()
      clearTimeout(back)
      host.remove()
    }
  }

  return { ...link, onOpen, each, watch, button }
}
