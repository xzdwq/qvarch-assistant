import { findNode } from '../../../../../../shared/http'
import { httpRequestOf } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'
import { SCRIPTS_GUIDE } from './guide'

const script = (what: string) => ({ type: 'string', description: what })
const FIELDS = { preScript: script('JS до отправки'), postScript: script('JS над ответом') }
const tell = (pre: string | undefined, post: string | undefined) => [pre?.trim() ? `Скрипт перед запросом:\n${pre}` : '', post?.trim() ? `Скрипт ответа:\n${post}` : ''].filter(Boolean).join('\n')

/** What runs around a request: other requests before it, a script before it, a script over its answer. */
export const spec: HttpFeature = {
  order: 50,
  label: 'Скрипты',
  words: ['скрипты', 'scripts', 'pre-request', 'до запроса', 'после ответа'],
  about: 'что выполнить до запроса и над ответом: другие запросы, JavaScript (qa, res, pm)',
  requestTabs: [
    { id: 'pre', order: 50, label: 'Перед', count: (r) => r.pre.requests.length + (r.pre.script.trim() ? 1 : 0) },
    { id: 'post', order: 60, label: 'После', count: (r) => (r.post.trim() ? 1 : 0) },
  ],
  folderTabs: [
    { id: 'pre', order: 50, label: 'Перед', count: (f) => (f.pre?.trim() ? 1 : 0) },
    { id: 'post', order: 60, label: 'После', count: (f) => (f.post?.trim() ? 1 : 0) },
  ],
  ai: {
    guide: SCRIPTS_GUIDE,
    request: {
      fields: { before: { type: 'array', items: { type: 'string' }, description: 'Запросы, выполняемые перед этим (id или имена, по порядку)' }, ...FIELDS },
      apply: (r, a, doc) => {
        if (Array.isArray(a.before)) r.pre.requests = a.before.map((ref) => httpRequestOf(doc, String(ref)).id).filter((id) => id !== r.id)
        if (a.preScript !== undefined) r.pre.script = String(a.preScript)
        if (a.postScript !== undefined) r.post = String(a.postScript)
      },
      tell: (r, doc) => [r.pre.requests.length ? `Перед запуском: ${r.pre.requests.map((id) => findNode(doc.items, id)?.name ?? id).join(', ')}` : '', tell(r.pre.script, r.post)].filter(Boolean).join('\n'),
    },
    folder: {
      fields: FIELDS,
      apply: (f, a) => {
        if (a.preScript !== undefined) f.pre = String(a.preScript)
        if (a.postScript !== undefined) f.post = String(a.postScript)
      },
      tell: (f) => tell(f.pre, f.post),
    },
  },
}
