import { clipText } from '../../shared/agent/clip'
import { EXT_API_HELP } from '../../shared/extensions/apiHelp'
import { appAreas } from '../../shared/extensions/appAreas'
import { extPutRisk } from '../../shared/extensions/extRisk'
import { extensionsFor, type BrowserExtension } from '../../shared/extensions/model'
import type { ExtensionsApi } from '../../shared/extensions/api'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { OFFSET, TAB_ARG, offsetArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

const idArg = { id: { type: 'string', description: 'id расширения (ext_list)' } }

/** The fields an agent may set (the rest — buttons' places, search — are the person's). */
const PUT_FIELDS = ['name', 'on', 'sites', 'css', 'js', 'background', 'strict', 'access', 'keepOpen'] as const satisfies ReadonlyArray<keyof BrowserExtension>

/** The call's fields as an extension's patch (only those given). */
function patchOf(a: Record<string, unknown>): Partial<BrowserExtension> {
  const out: Record<string, unknown> = {}
  for (const k of PUT_FIELDS) if (a[k] !== undefined) out[k] = a[k]
  return out as Partial<BrowserExtension>
}

function extOf(api: ExtensionsApi, id: string): BrowserExtension {
  const x = api.list().find((e) => e.id === id)
  if (!x) throw new Error(`Нет расширения ${id} — список: ext_list`)
  return x
}

/** An extension in a few lines: id, name, sites, its parts, its background now. */
function brief(api: ExtensionsApi, x: BrowserExtension): string {
  const st = api.states()[x.id]
  const parts = [x.css.trim() && 'css', x.js.trim() && 'js', x.background.trim() && 'фон', x.strict && 'строгий'].filter(Boolean).join(', ') || 'пусто'
  const bg = st ? `фон: ${st.state}${st.error ? ` (${st.error})` : ''}` : 'фона нет'
  return `- ${x.id}: «${x.name}» ${x.on ? 'вкл' : 'выкл'}; сайты: ${x.sites.join(', ') || '—'}; ${parts}; ${bg}${x.access.length ? `; доступ к приложению: ${x.access.join(', ')}` : ''}${x.keepOpen ? `; в фоне: ${x.keepOpen}` : ''}`
}

/** The built-in browser's extensions: written, turned on, their logs. */
export const toolModule: ToolModule = { area: 'browser', about: 'расширения сайтов: свой CSS / JS, триггеры и кнопки на сайте, действия в приложении по ним (окна, задачи, «Моя работа», блокнот)', tools: extensionTools,
  rules: [
    {
      id: 'browser.extApp',
      text: 'Действие в приложении по событию на сайте («когда на сайте… — добавь в работу / в блокнот», «кнопка у каждой карточки») — расширение с ext.app и access, оно работает само, без ИИ. Окно подтверждения (ui.form) — как просит пользователь; не сказал — спроси до создания, нужно ли оно.',
    },
    {
      id: 'browser.extAppMake',
      text: 'Перед кодом расширения с ext.app посмотри страницу (page_read, page_eval) и её запросы (onDone + ext_log), потом пиши селекторы и фильтр. Настраиваемое (поля, длительность, папка, селекторы) — константами в начале кода. Создал — проверь ext_log.',
    },
  ],
}

/**
 * The built-in browser's extensions for the agent: see them, read one (none — the API they are written with), save
 * one (background code or strict asks the person first), load the tabs again, read its console, remove one.
 */
export function extensionTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'ext_list',
      access: 'read',
      description: toolDoc({ does: 'Расширения встроенного браузера', returns: 'id, сайты, части, состояние фона каждого' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const api = await c.extensions()
        const list = api.list()
        return list.length ? list.map((x) => brief(api, x)).join('\n') : 'Расширений нет'
      },
    },
    {
      name: 'ext_get',
      access: 'read',
      description: toolDoc({ does: 'Расширение целиком; без id — справка: из чего состоит расширение, триггеры и кнопки на сайте, API qa (страница) и ext (фон), действия в приложении ext.app', when: 'перед созданием или правкой расширения — справка', returns: 'css, js, фон' }),
      inputSchema: { type: 'object', properties: { ...idArg, offset: OFFSET } },
      run: async (a) => {
        const id = opt(a.id)
        if (!id) return EXT_API_HELP
        const x = extOf(await c.extensions(), id)
        const { places: _places, search: _search, ...shown } = x
        return clipText(JSON.stringify(shown, null, 2), offsetArg(a.offset))
      },
    },
    {
      name: 'ext_put',
      access: 'write',
      description: toolDoc({
        does: 'Создать (без id) или изменить расширение — только меняемые поля; открытые вкладки его сайтов перезагружаются; новый или изменённый фон, strict и новый access — после подтверждения пользователя',
        when: 'справка прочитана (ext_get без id)',
        returns: 'расширение и перезагруженные вкладки',
      }),
      inputSchema: {
        type: 'object',
        properties: {
          ...idArg,
          name: { type: 'string' },
          on: { type: 'boolean' },
          sites: { type: 'array', items: { type: 'string' }, description: 'шаблоны сайтов: app.example.com, *.example.com, префикс адреса, * — все' },
          css: { type: 'string' },
          js: { type: 'string', description: 'скрипт страницы (qa — связь с расширением)' },
          background: { type: 'string', description: "код фона (ext — API фона); '' — без фона" },
          strict: { type: 'boolean', description: 'трафик сайтов только через фон (фон не работает — запросы блокируются)' },
          access: { type: 'array', items: { type: 'string', enum: appAreas.map((x) => x.id) }, description: `что из приложения открыто фону (ext.app), только нужное: ${appAreas.map((x) => `${x.id} — ${x.about}`).join('; ')}` },
          keepOpen: { type: 'string', description: "адрес страницы сайта, открытой в фоне, пока расширение включено (скрипт страницы и кнопки работают без вкладки — плеер, чат); '' — нет" },
        },
      },
      risk: async (a) => {
        // (the browser not reachable — the step fails anyway; asked as the riskier)
        try {
          const id = opt(a.id)
          const api = await c.extensions()
          return extPutRisk(patchOf(a), id ? api.list().find((e) => e.id === id) : undefined)
        } catch {
          return 'risky'
        }
      },
      run: async (a) => {
        const api = await c.extensions()
        const id = opt(a.id)
        if (id) extOf(api, id)
        const x = api.put({ ...patchOf(a), ...(id ? { id } : {}) })
        const tabs = await reapplyTabs(c, api, x)
        return `${brief(api, x)}\nПерезагружены вкладки: ${tabs.length ? tabs.join(', ') : 'нет открытых'}`
      },
    },
    {
      name: 'ext_reapply',
      access: 'run',
      description: toolDoc({ does: 'Перезагрузить вкладки, чтобы применились расширения: tabId — эту; иначе все открытые вкладки сайтов расширения id или любых включённых', returns: 'перезагруженные вкладки' }),
      inputSchema: { type: 'object', properties: { ...TAB_ARG, ...idArg } },
      run: async (a) => {
        const api = await c.extensions()
        const tabId = opt(a.tabId)
        if (tabId) {
          api.reapply(tabId)
          return `Перезагружена вкладка ${tabId}`
        }
        const id = opt(a.id)
        const tabs = await reapplyTabs(c, api, id ? extOf(api, id) : undefined)
        return tabs.length ? `Перезагружены вкладки: ${tabs.join(', ')}` : 'Нет открытых вкладок с этими расширениями'
      },
    },
    {
      name: 'ext_log',
      access: 'read',
      description: toolDoc({ does: 'Консоль расширения', returns: 'строки фона и его страниц: ошибки, console.log' }),
      inputSchema: { type: 'object', properties: { ...idArg, offset: OFFSET }, required: ['id'] },
      run: async (a) => {
        const api = await c.extensions()
        const id = str(a.id, 'id', 200)
        extOf(api, id)
        const lines = api.log(id)
        if (!lines.length) return 'Консоль пуста'
        const text = lines.map((l) => `${new Date(l.at).toLocaleTimeString()} ${l.level} [${l.from}] ${l.text}`).join('\n')
        return clipText(text, offsetArg(a.offset))
      },
    },
    {
      name: 'ext_remove',
      access: 'write',
      description: toolDoc({ does: 'Удалить расширение — после подтверждения пользователя' }),
      inputSchema: { type: 'object', properties: idArg, required: ['id'] },
      risk: 'risky',
      run: async (a) => {
        const api = await c.extensions()
        const x = extOf(api, str(a.id, 'id', 200))
        api.remove(x.id)
        return `Удалено «${x.name}»`
      },
    },
  ]
}

/** The open tabs on an extension's sites (none given — on any on extension's), their pages loaded again. */
async function reapplyTabs(c: ToolCtx, api: ExtensionsApi, x?: BrowserExtension): Promise<string[]> {
  const exts = x ? (x.on ? [x] : []) : api.list()
  const tabs = (await c.page()).tabs().filter((t) => extensionsFor(exts, t.url).length > 0)
  for (const t of tabs) api.reapply(t.id)
  return tabs.map((t) => t.id)
}
