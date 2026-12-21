import { appContextText, type AppContextSnapshot } from '../../shared/agent/appContext'
import { APP_SECTIONS, APP_SECTION_LABEL } from '../../shared/appSections'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { chatUrl } from '../../shared/notebook/links'
import { opt, str } from './toolArgs'

const SECTIONS_SAID = APP_SECTIONS.map((s) => `${s} — ${APP_SECTION_LABEL[s]}`).join(', ')

/** The app itself: where the person is, and the window shown elsewhere (a section, what is open there). */
export function appTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'app_where',
      // (where the owner is — not for an agent someone else called)
      access: 'run',
      description: 'Где пользователь в приложении сейчас: раздел и что в нём открыто (заметка, вкладка браузера, день).',
      inputSchema: { type: 'object', properties: {} },
      run: async () => appContextText(await c.ui<AppContextSnapshot>('where', {})),
    },
    {
      name: 'app_open',
      access: 'run',
      description: `Перейти в раздел приложения и открыть в нём нужное. Разделы: ${SECTIONS_SAID}. target: note — путь заметки (notebook), url — адрес в новой вкладке или tabId — вкладка (browser), day — YYYY-MM-DD (work), request — id запроса (http). Окно не выводится поверх других программ.`,
      inputSchema: {
        type: 'object',
        properties: {
          section: { type: 'string', enum: [...APP_SECTIONS] },
          target: { type: 'object', properties: { note: { type: 'string' }, url: { type: 'string' }, tabId: { type: 'string' }, day: { type: 'string' }, request: { type: 'string' } } },
        },
        required: ['section'],
      },
      run: async (a) => {
        const section = str(a.section, 'section', 40)
        const t = (a.target ?? {}) as Record<string, unknown>
        const url = opt(t.url)?.slice(0, 4000)
        if (url && !/^https?:\/\//i.test(url)) throw new Error('Только http(s) адреса')
        const target = Object.fromEntries(['note', 'tabId', 'day', 'request'].map((k) => [k, opt(t[k])?.slice(0, 400)]).concat([['url', url]]).filter(([, v]) => v))
        return appContextText(await c.ui<AppContextSnapshot>('navigate', { section, target }))
      },
    },
    {
      name: 'chat_read',
      // (another chat's talk — the owner's only)
      access: 'run',
      description: 'Чат Qvarch по ссылке qvarch://chat/<id> (или id): название, ИИ в нём и последние сообщения. Так открываются ссылки на чаты, которые присылает пользователь.',
      inputSchema: { type: 'object', properties: { url: { type: 'string' }, count: { type: 'number', description: 'сколько последних сообщений, по умолчанию 40' } }, required: ['url'] },
      run: async (a) => {
        const raw = str(a.url, 'url', 200).trim()
        const url = /^[\w-]{4,64}$/.test(raw) ? chatUrl(raw) : raw
        return c.ui<string>('chatRead', { url, ...(typeof a.count === 'number' ? { count: a.count } : {}) })
      },
    },
  ]
}
