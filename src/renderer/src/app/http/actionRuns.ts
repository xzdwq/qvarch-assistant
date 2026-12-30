import type { ActionRun } from '@shared/actions/action'
import { findNode, newRequest } from '@shared/http'
import { withHttpDoc } from '../../lib/httpImport'
import { going, runRequest } from '../../lib/httpRuns'
import { openHttp } from '../../lib/views'

export const runs: Record<string, ActionRun> = {
  async newRequest({ url, name }) {
    const address = url ? String(url) : ''
    const made = { ...newRequest(name ? String(name) : address.replace(/^https?:\/\//i, '') || undefined), url: address }
    await withHttpDoc((doc) => void doc.items.push(made), true)
    openHttp(made.id)
    return { said: `Создан запрос «${made.name}»`, value: made.id }
  },
  async send({ request }) {
    const id = String(request)
    const doc = await withHttpDoc((d) => d, false)
    const req = findNode(doc.items, id)
    if (!req) throw new Error('такого запроса уже нет')
    if (req.type === 'folder') throw new Error(`«${req.name}» — папка: отправить можно запрос из неё`)
    openHttp(id)
    if (going.has(id)) return { said: `«${req.name}» уже выполняется` }
    // (a stream goes on until it is stopped: the line does not wait for it)
    void runRequest(req, doc)
    return { said: `Отправлен «${req.name}»` }
  },
}
