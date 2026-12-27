import { DEFAULT_HTTP_SETTINGS, type HttpDoc } from '../../../../../../shared/http'
import { timeoutOf } from '../../../../../../shared/httpOptions'
import { kvText, rowsOf } from '../../agentArgs'
import type { AgentArgs } from '../../httpFeature'

/** The common settings read, those given — changed first. */
export function settingsText(doc: Pick<HttpDoc, 'settings'>, a: AgentArgs): string {
  const s = (doc.settings ??= { ...DEFAULT_HTTP_SETTINGS })
  if (a.userAgent !== undefined) s.userAgent = String(a.userAgent)
  if (a.headers) s.headers = rowsOf(a.headers)
  if (a.timeoutSec !== undefined) {
    const sec = timeoutOf(a.timeoutSec)
    if (!sec) throw new Error('timeoutSec — число секунд больше нуля')
    s.timeoutSec = sec
  }
  return [`User-Agent: ${s.userAgent}`, `Ждать ответа: ${s.timeoutSec} с`, s.headers.some((h) => h.key) ? ['Заголовки:', ...kvText(s.headers)].join('\n') : 'Общих заголовков нет', `История ответов: ${s.history === false ? 'выключена' : 'включена'}`].join('\n')
}
