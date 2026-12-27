/// <reference lib="dom" />

/** A description a viewer shows: its text when the page holds it, else where it is (as the page names it). */
export interface PageDoc {
  title?: string
  url?: string
  spec?: string
}
/** What a page (or a frame) says of its API description. */
export interface PageLook {
  /** The viewer it shows (none — an ordinary page). */
  viewer?: string
  /** The viewer's descriptions, the one shown now first. */
  docs: PageDoc[]
  /** The addresses the page has loaded that may be a description. */
  loaded: string[]
  /** Its scripts that may name one (a swagger-initializer.js). */
  scripts: string[]
  here: string
}

/**
 * Looks at the page it runs in — sent there as text (executeJavaScript), so all it needs is inside, a viewer is a
 * rule of VIEWERS: how it is known, what it shows. `markOnly` — only which viewer it is (asked after every load).
 * A viewer built as a module leaves nothing in `window`: its description is among what the page has loaded.
 */
export function lookAtPage(markOnly: boolean): PageLook {
  type Loose = Record<string, any>
  const win = window as unknown as Loose
  const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : v && typeof v === 'object' ? JSON.stringify(v) : undefined)
  const json = (s: string | null | undefined): any => {
    try {
      return JSON.parse(s ?? '')
    } catch {
      return undefined
    }
  }
  const quiet = <T>(f: () => T): T | undefined => {
    try {
      return f()
    } catch {
      return undefined
    }
  }

  /** A Scalar configuration (one, several, with sources, the older `spec`) → its descriptions. */
  const scalarDocs = (c: any): PageDoc[] => {
    if (!c || typeof c !== 'object') return []
    if (Array.isArray(c)) return c.flatMap(scalarDocs)
    const inner = [...scalarDocs(c.sources), ...scalarDocs(c.spec)]
    const spec = typeof c.content === 'function' ? undefined : text(c.content)
    return [...(c.url || spec ? [{ title: c.title ?? c.slug, url: c.url, spec }] : []), ...inner]
  }
  const scalarTag = () => document.querySelector<HTMLElement>('#api-reference[data-url], #api-reference[data-configuration], script#api-reference')
  const scalarCall = () => [...document.scripts].map((s) => (s.src ? '' : (s.textContent ?? ''))).filter((s) => /createApiReference/.test(s))

  const VIEWERS: Array<{ title: string; is: () => unknown; docs: () => PageDoc[] }> = [
    {
      title: 'Swagger UI',
      is: () => win.ui?.specSelectors || document.querySelector('.swagger-ui'),
      docs: () => {
        const ui = win.ui as Loose | undefined
        if (!ui) return []
        const sel = ui.specSelectors ?? {}
        const c = quiet(() => ui.getConfigs()) ?? {}
        const js = quiet(() => sel.specJson().toJS()) as Loose | undefined
        const named = (Array.isArray(c.urls) ? c.urls : []).map((u: Loose) => ({ title: u.name, url: u.url })) as PageDoc[]
        const now = quiet(() => sel.url()) || c.url || (named.find((u) => u.title === c['urls.primaryName']) ?? named[0])?.url
        const shown: PageDoc = { title: named.find((u) => u.url === now)?.title, url: now, spec: js && (js.openapi || js.swagger) ? JSON.stringify(js) : undefined }
        return [shown, ...named.filter((u) => u.url !== now)]
      },
    },
    {
      title: 'Scalar',
      is: () => win.Scalar?.createApiReference || scalarTag() || document.querySelector('.scalar-app, .scalar-api-reference') || scalarCall().length,
      docs: () => {
        const tag = scalarTag()
        const own = tag ? [...scalarDocs({ url: tag.dataset.url }), ...scalarDocs(json(tag.dataset.configuration)), ...(tag.textContent?.trim() ? [{ spec: tag.textContent.trim() }] : [])] : []
        // (the call's settings are code, not JSON: the addresses named in it)
        const called = scalarCall().flatMap((s) => [...s.matchAll(/(?:^|[\s{,'"])url['"]?\s*:\s*(["'`])([^"'`$]+)\1/g)].map((m) => ({ url: m[2] })))
        return [...own, ...called]
      },
    },
    {
      title: 'Redoc',
      is: () => document.querySelector('redoc[spec-url], .redoc-wrap'),
      docs: () => {
        const at = document.querySelector('redoc[spec-url]')?.getAttribute('spec-url')
        const held = quiet(() => win.__redoc_state.spec.data) as Loose | undefined
        return [{ url: at ?? undefined, spec: held && (held.openapi || held.swagger) ? JSON.stringify(held) : undefined }].filter((d) => d.url || d.spec)
      },
    },
  ]

  const viewer = VIEWERS.find((v) => quiet(v.is))
  const look: PageLook = { viewer: viewer?.title, docs: [], loaded: [], scripts: [], here: document.baseURI || location.href }
  if (markOnly) return look
  look.docs = (viewer && quiet(viewer.docs)) ?? []
  look.scripts = [...document.scripts].map((s) => s.src).filter((s) => /swagger|initializer/i.test(s))
  const names = (quiet(() => performance.getEntriesByType('resource')) ?? []).map((e) => {
    // (asked through a viewer's own proxy: the address behind it)
    const behind = quiet(() => new URL(e.name).searchParams.get('scalar_url'))
    return behind || e.name
  })
  const looksNamed = (u: string) => /openapi|swagger|api-?docs/i.test(u)
  const files = names.filter((u) => /^https?:/.test(u) && !/\.(m?js|css|map|png|svg|ico|woff2?|html?)([?#]|$)/i.test(u) && (looksNamed(u) || /\.(json|ya?ml)([?#]|$)/i.test(u)))
  look.loaded = [...new Set([...files.filter(looksNamed), ...files])].slice(0, 12)
  return look
}
/** The look as the text a page runs. */
export const lookScript = (markOnly: boolean): string => `(${lookAtPage.toString()})(${markOnly})`
