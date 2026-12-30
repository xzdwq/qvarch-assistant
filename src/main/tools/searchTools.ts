import { appAction } from '../../renderer/src/app/search/actions/appActions'
import { checkPlan, PLAN_MAX, planLine, planRisk, readPlan } from '../../shared/actions/plan'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import type { ToolModule } from './toolModule'
import { opt } from './toolArgs'
import { TOUCH } from '../../shared/agent/touches'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { findText } from '../../shared/things/findText'
import { FIND_LIMIT } from '../../shared/things/thing'
import { THING_KINDS } from '../../shared/things/things'

/** The app-wide search: what the app keeps, how it is tied together, what can be done. */
export const toolModule: ToolModule = { area: 'core', about: 'поиск по всему приложению и связям, действия приложения', tools: searchTools }

const QUERY_MAX = 500
const WITHIN_MAX = 10
/** `within` as given: a list, or one value. */
const withinArg = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).flatMap((x) => opt(x) ?? []).slice(0, WITHIN_MAX)

/** The plan in words (one that cannot be read — nothing). */
function lineOf(plan: unknown): string {
  try {
    return planLine(readPlan(plan), appAction)
  } catch {
    return ''
  }
}

export function searchTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'app_find',
      // (tasks, time, requests are the owner's: another person's turn has no search over them)
      access: 'run',
      risk: 'read',
      atHand: true,
      touches: (a) => {
        const words = TOUCH.s(a.query) || withinArg(a.within).join(', ')
        return [{ kind: 'search', op: 'search', ref: words, label: TOUCH.cut(words) }]
      },
      description: toolDoc({
        does: 'Найти по всему приложению: заметки, доски, задачи, блоки времени, HTTP-запросы, чаты, функции самого приложения (разделы, настройки, инструменты, блоки) и действия — и что с найденным связано',
        when: 'неизвестно, где лежит нужное, или нужны связи: что относится к задаче, адресу, чату; где в приложении то, о чём спрашивает человек; какое действие это делает',
        not: 'чтения заметки по ссылке — kb_read',
        returns: 'группы с id, ссылкой на место в заметке и началом содержимого; связи с причинами; действия с параметрами (для app_do); сам поиск ничего не запускает и не открывает',
      }),
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Слова, ключ задачи или адрес; можно не давать, если есть within' },
          within: {
            type: 'array',
            items: { type: 'string' },
            description: `Только связанное с каждым из значений: id объекта из ответа (task:ABC-12, note:Папка/Имя.md — с query ещё и места в тексте самой заметки); вид — ${THING_KINDS.map((k) => `kind:${k.id} (${k.title.toLowerCase()})`).join(', ')}; функция из ответа (section:http — что в ней живёт, block:http — заметки с таким блоком); что есть в заметке — tag:<тег>, table:<таблица>, endpoint:</путь>, host:<сайт>, emoji:<эмодзи>`,
          },
          limit: { type: 'number', description: `Сколько найденного каждого вида: ${FIND_LIMIT.def}, не больше ${FIND_LIMIT.max}` },
        },
      },
      run: async (a) => {
        const query = (opt(a.query) ?? '').slice(0, QUERY_MAX)
        const within = withinArg(a.within)
        if (!query && !within.length) throw new Error('Нужен query или within')
        return findText(c.find({ query, ...(within.length ? { within } : {}), ...(typeof a.limit === 'number' && Number.isFinite(a.limit) ? { limit: a.limit } : {}) }))
      },
    },
    {
      name: 'app_do',
      access: 'run',
      atHand: true,
      // (a plan that will not be done is refused in `run`, by what is wrong with it — nothing to confirm)
      risk: (a) => {
        try {
          return planRisk(readPlan(a.plan), appAction)
        } catch {
          return 'read'
        }
      },
      touches: (a) => {
        const line = lineOf(a.plan)
        return line ? [{ kind: 'tool', op: 'run', ref: line, label: TOUCH.cut(line) }] : []
      },
      description: toolDoc({
        does: 'Выполнить действия приложения из app_find, одно или цепочкой: создать, открыть, включить, настроить вид окна',
        when: 'человек просит сделать что-то в самом приложении и для этого нет отдельного инструмента',
        not: 'правки текста заметок, страниц и запросов — у них свои инструменты',
        returns: 'что сделано; или на каком шаге и почему остановилось (сделанное не откатывается)',
      }),
      inputSchema: {
        type: 'object',
        properties: {
          plan: {
            type: 'array',
            description: `Шаги по порядку, не больше ${PLAN_MAX}: [{ "do": "browser.open", "with": { "url": "https://example.com" } }, { "do": "check.watch", "with": { "tab": { "from": 0 } } }]. from — взять то, что дал шаг с этим номером (с 0)`,
            items: { type: 'object', properties: { do: { type: 'string', description: 'id действия из app_find' }, with: { type: 'object', description: 'параметр: значение' } }, required: ['do'] },
          },
        },
        required: ['plan'],
      },
      run: async (a) => {
        const plan = checkPlan(readPlan(a.plan), appAction, 'ai')
        // (no one there to confirm it)
        if (c.outside && planRisk(plan, appAction) === 'risky') throw new Error('В плане есть рискованный шаг, а подтвердить его здесь некому: ничего не выполнено. Предложи человеку сделать это в приложении')
        return c.ui<string>('do', { plan })
      },
    },
  ]
}
