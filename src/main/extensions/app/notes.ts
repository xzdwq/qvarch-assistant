import { eachLimited } from '../../../shared/eachLimited'
import { propAs, propText, propTypeOf, withProp, type PropValue } from '../../../shared/notebook/noteProps'
import { notesOfTree } from '../../../shared/notebook/noteQuery'
import { withKeptImages } from '../../../shared/web/htmlMd'
import { modelMask } from '../../agent/modelMask'
import { noteArg } from '../../tools/toolArgs'
import { fieldsOf, textArg, type AppHost, type AppMethod } from '../appHost'

const TEXT_MAX = 5_000_000
/** Pictures of one page taken at once, and in all. */
const IMAGES_AT_ONCE = 4
const IMAGES_MAX = 200

const bodyArg = (v: unknown): string => {
  const s = typeof v === 'string' ? v : ''
  if (s.length > TEXT_MAX) throw new Error('Слишком длинный текст')
  return s
}
/** A property's value as a note keeps it (anything not of its kinds — its text). */
function propOf(v: unknown): PropValue {
  if (Array.isArray(v)) return v.map(String)
  const p = typeof v === 'number' || typeof v === 'boolean' ? v : String(v ?? '')
  return propAs(propTypeOf(p), p)
}

/** The additions, one after another: two at once would each write over the other's. */
let adding: Promise<unknown> = Promise.resolve()
async function append(h: AppHost, path: string, text: string): Promise<void> {
  const was = await h.ui<string>('read', { path })
  await h.ui('write', { path, text: `${was.trimEnd() ? `${was.trimEnd()}\n\n` : ''}${text.trim()}\n`, quiet: true })
}

/** The notebook: notes made, added to, read (hidden values masked: a background may send what it has anywhere), found; a page made Markdown. */
export const actions = {
  create: async (h, _from, raw) => {
    const a = fieldsOf(raw)
    const name = textArg(a.name, 'name', 300).slice(0, 150)
    const folder = (typeof a.folder === 'string' ? a.folder : '').replace(/^[\s/]+|[\s/]+$/g, '')
    let text = bodyArg(a.text)
    for (const [k, v] of Object.entries(fieldsOf(a.props))) text = withProp(text, k, propOf(v))
    return h.ui<string>('create', { dir: folder, name, text, quiet: true })
  },
  append: async (h, _from, path, text) => {
    const to = noteArg(h.tree, path)
    const body = textArg(bodyArg(text), 'text', TEXT_MAX)
    const mine = adding.then(() => append(h, to, body))
    adding = mine.catch(() => undefined)
    await mine
    return to
  },
  read: async (h, _from, path) => modelMask.text(await h.ui<string>('read', { path: noteArg(h.tree, path) })),
  find: (h, _from, raw) => {
    const a = fieldsOf(raw)
    const prop = textArg(a.prop, 'prop', 200)
    const value = propText(propOf(a.value))
    const has = (v: PropValue | undefined) => v !== undefined && (Array.isArray(v) ? v.includes(value) : propText(v) === value)
    return notesOfTree(h.tree())
      .filter((n) => Object.hasOwn(n.props, prop) && has(n.props[prop]))
      .map((n) => n.path)
  },
  fromHtml: async (h, from, raw) => {
    const a = fieldsOf(raw)
    const baseUrl = textArg(a.baseUrl, 'baseUrl', 5000)
    if (!/^https?:\/\//i.test(baseUrl)) throw new Error('baseUrl — адрес страницы (http, https)')
    const { md, images } = await h.ui<{ md: string; images: string[] }>('htmlToMd', { html: textArg(bodyArg(a.html), 'html', TEXT_MAX), baseUrl })
    if (a.images === false) return md
    const kept = new Map<string, string>()
    await eachLimited(images.slice(0, IMAGES_MAX), IMAGES_AT_ONCE, async (url) => {
      if (from.signal.aborted) return
      // (one not to be had stays a link to the site)
      const file = await h.image(url).catch(() => undefined)
      if (file) kept.set(url, file)
    })
    return withKeptImages(md, kept)
  },
} satisfies Record<string, AppMethod>
