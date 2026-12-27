import { toolDoc } from '../../../../shared/agent/spec/toolDoc'
import { REQUEST_REF } from './agentArgs'
import type { HttpAgentTool } from './httpFeature'
import { AGENT_FEATURES, HTTP_FEATURES } from './httpFeatures'

/**
 * The agent's tools of the HTTP section, put together from its features: those that are the whole collection's (read,
 * save, run — their fields come from the features) and each feature's own. The agent sees a line of each; a tool
 * loaded brings its feature's guide, `http_guide` gives any other.
 */
export type HttpToolOf = HttpAgentTool & { guide?: { id: string; text: string } }

const fieldsOf = (part: 'request' | 'folder') => Object.assign({}, ...AGENT_FEATURES.map((f) => f.ai[part]?.fields ?? {})) as Record<string, unknown>
const PLACE = { folder: { type: 'string', description: 'Куда: id папки или путь «A/B» (создаётся)' }, name: { type: 'string' } }

const ownTools = (): HttpAgentTool[] => [
  {
    name: 'http_list',
    access: 'read',
    description: toolDoc({ does: 'Коллекция раздела HTTP', returns: 'папки и запросы (метод, имя, адрес, id), имена переменных {{…}} и окружения' }),
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'http_guide',
    access: 'read',
    description: toolDoc({ does: 'Как устроена возможность раздела HTTP', returns: 'полное описание; без параметров — список возможностей по строке' }),
    inputSchema: { type: 'object', properties: { feature: { type: 'string', enum: AGENT_FEATURES.map((f) => f.id) } } },
  },
  {
    name: 'http_get',
    access: 'read',
    description: toolDoc({ does: 'Запрос или папка раздела HTTP целиком', returns: 'всё, что в них задано' }),
    inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Запрос — id или имя; папка — id или путь «A/B»' } }, required: ['ref'] },
  },
  {
    name: 'http_save',
    access: 'write',
    description: toolDoc({ does: 'Создать запрос в разделе HTTP (без id) или изменить (id): заданные поля меняются, остальные остаются; в адресе и полях можно {{переменные}}', returns: 'сохранённый запрос (он выделяется в разделе)', rules: ['http.save', 'http.guide'] }),
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...PLACE, ...fieldsOf('request') } },
  },
  {
    name: 'http_folder_save',
    access: 'write',
    description: toolDoc({ does: 'Создать папку раздела HTTP (без id) или изменить (id): имя, место, общее для её запросов, как она запускается', returns: 'сохранённая папка', rules: ['http.guide'] }),
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, ...PLACE, ...fieldsOf('folder') } },
  },
  {
    name: 'http_delete',
    access: 'write',
    risk: 'risky',
    description: toolDoc({ does: 'Удалить из раздела HTTP запрос или папку (со всем, что в ней)' }),
    inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Запрос — id или имя; папка — id' } }, required: ['ref'] },
  },
  {
    name: 'http_run',
    access: 'run',
    // (a request that may change the server's data)
    risk: 'asks',
    description: toolDoc({ does: 'Выполнить сохранённый запрос раздела HTTP — с переменными коллекции, его запросами и скриптами «перед»; переменные, заданные скриптами, сохраняются', returns: 'ответ и итог его проверок (видно и в разделе)', rules: ['http.save', 'http.protected'] }),
    inputSchema: { type: 'object', properties: { ref: REQUEST_REF }, required: ['ref'] },
  },
]

/** Every tool, a feature's own with its guide. */
export const httpAgentTools = (): HttpToolOf[] => [...ownTools(), ...AGENT_FEATURES.flatMap((f) => (f.ai.tools ?? []).map((t) => ({ ...t, guide: { id: f.id, text: f.ai.guide } })))]

/** What `http_guide` answers: the features a line each, or one in full. */
export function httpGuideText(feature?: string): string {
  if (!feature) return ['Возможности раздела HTTP (подробно — http_guide с feature):', ...HTTP_FEATURES.map((f) => ('none' in f.ai ? `- ${f.label} — ${f.about}; только у человека: ${f.ai.none}` : `- ${f.id} — ${f.about}${f.ai.tools?.length ? ` [${f.ai.tools.map((t) => t.name).join(', ')}]` : ''}`))].join('\n')
  const f = AGENT_FEATURES.find((x) => x.id === feature)
  if (!f) throw new Error(`Нет возможности «${feature}». Есть: ${AGENT_FEATURES.map((x) => x.id).join(', ')}`)
  return `## ${f.label}\n${f.ai.guide}`
}
