import type { HttpDoc } from '../../../../../../shared/http'
import { parseCurl } from '../../../../../../shared/httpCurl'
import { textOf } from '../../agentArgs'
import { httpRequestText, placed } from '../../agentRequest'
import type { AgentArgs } from '../../httpFeature'

/** A cURL command made a request of the collection: the request, and what of the command did not come over. */
export function takeCurlOf(doc: Pick<HttpDoc, 'items'>, a: AgentArgs): { id: string; text: string } {
  const { request, notes } = parseCurl(textOf(a.curl, 'curl — команда'))
  if (typeof a.name === 'string' && a.name.trim()) request.name = a.name.trim()
  placed(doc, request, true, a.folder)
  return { id: request.id, text: [httpRequestText(request, doc), notes.length ? `Не перенеслось: ${notes.join('; ')}` : ''].filter(Boolean).join('\n') }
}
