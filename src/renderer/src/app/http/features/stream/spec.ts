import { FEED_LIMITS } from '../../../../../../shared/httpFeed'
import type { HttpFeature } from '../../httpFeature'

/** An answer that comes as messages (Server-Sent Events): known by its type, nothing to switch on. */
export const spec: HttpFeature = {
  order: 47,
  label: 'Поток сообщений (SSE)',
  words: ['sse', 'поток', 'stream', 'event-stream', 'события сервера'],
  about: 'ответ text/event-stream по мере прихода: события, их данные, пределы',
  ai: {
    guide: `Ответ text/event-stream читается как поток сам, настраивать запрос не нужно (часть серверов ждёт заголовок Accept: text/event-stream или поле stream в теле).
- http_run слушает, пока сервер не закроет поток, не выйдет options.streamSec (не задан — время ожидания ответа) или не придёт options.streamMax сообщений; конец по пределу — не ошибка. Бесконечному потоку ставь предел.
- В ответе — последние сообщения: событие и данные. В скрипте «После» они в res.messages: {dir, event, id, text, at, json()}; res.body — поток как пришёл.
- Хранятся последние ${FEED_LIMITS.messages} сообщений. Сам поток не переподключается.`,
  },
}
