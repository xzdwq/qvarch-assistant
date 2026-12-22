import { appContextText, type AppContextSnapshot } from '../../shared/agent/appContext'
import { SECTIONS } from '../../renderer/src/app/sectionModules'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { chatUrl } from '../../shared/notebook/links'
import { opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

/** The sections, as their modules say: their ids and names; what may be asked opened in each (a field → `section: what`). */
const SECTIONS_SAID = SECTIONS.map((s) => `${s.id} — ${s.label}`).join(', ')
const TARGETS = Object.fromEntries(SECTIONS.flatMap((s) => Object.entries(s.opens ?? {}).map(([field, what]) => [field, { type: 'string', description: `${s.id}: ${what}` }])))
const TARGET_MAX = 4000

/** The app itself: where the person is, the sections, the chats — always given. */
export const toolModule: ToolModule = { area: 'core', about: 'окно приложения: разделы, где пользователь, чаты', tools: appTools }

/** The app itself: where the person is, and the window shown elsewhere (a section, what is open there). */
export function appTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'app_where',
      // (where the owner is — not for an agent someone else called)
      access: 'run',
      description: toolDoc({ does: 'Где пользователь в приложении сейчас', when: 'пользователь мог сменить место', returns: 'раздел и что в нём открыто (заметка, вкладка браузера, день)' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => appContextText(await c.ui<AppContextSnapshot>('where', {})),
    },
    {
      name: 'app_open',
      access: 'run',
      description: toolDoc({ does: 'Перейти в раздел приложения и открыть в нём нужное (окно не выводится поверх других программ)', when: 'работа — в другом разделе', returns: 'где пользователь теперь' }),
      inputSchema: {
        type: 'object',
        properties: {
          section: { type: 'string', enum: SECTIONS.map((s) => s.id), description: SECTIONS_SAID },
          target: { type: 'object', properties: TARGETS },
        },
        required: ['section'],
      },
      run: async (a) => {
        const section = str(a.section, 'section', 40)
        const t = (a.target ?? {}) as Record<string, unknown>
        // (the fields the sections say, as strings; what each means — the section's own to check)
        const target = Object.fromEntries(Object.keys(TARGETS).flatMap((k) => {
          const v = opt(t[k])?.slice(0, TARGET_MAX)
          return v ? [[k, v]] : []
        }))
        return appContextText(await c.ui<AppContextSnapshot>('navigate', { section, target }))
      },
    },
    {
      name: 'chat_read',
      // (another chat's talk — the owner's only)
      access: 'run',
      description: toolDoc({ does: 'Прочитать чат Qvarch', when: 'пользователь прислал ссылку на чат', returns: 'название, ИИ в нём и последние сообщения' }),
      inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'qvarch://chat/<id> или id' }, count: { type: 'number', description: 'сколько последних сообщений, по умолчанию 40' } }, required: ['url'] },
      run: async (a) => {
        const raw = str(a.url, 'url', 200).trim()
        const url = /^[\w-]{4,64}$/.test(raw) ? chatUrl(raw) : raw
        return c.ui<string>('chatRead', { url, ...(typeof a.count === 'number' ? { count: a.count } : {}) })
      },
    },
  ]
}
