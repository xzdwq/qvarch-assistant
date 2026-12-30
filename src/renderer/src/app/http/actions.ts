import type { ActionSet } from '../../../../shared/actions/action'

/** The HTTP section: what is made in its collection. */
export const actions: ActionSet = {
  order: 30,
  of: 'section:http',
  actions: {
    newRequest: {
      title: 'Новый HTTP-запрос',
      words: ['создать', 'создать запрос', 'добавить запрос', 'новый запрос', 'new request', 'create request', 'create', 'http', 'api'],
      about: 'запрос в коллекции раздела HTTP',
      icon: 'api',
      takes: { url: { title: 'адрес', type: 'url', optional: true }, name: { title: 'название', type: 'text', optional: true } },
      gives: 'request',
      risk: 'write',
      ai: true,
    },
    send: {
      title: 'Отправить HTTP-запрос',
      line: 'Отправить {request}',
      words: ['отправить', 'отправить запрос', 'выполнить запрос', 'запустить запрос', 'send', 'run request'],
      about: 'запрос открывается в разделе HTTP и уходит; ответ — там же',
      icon: 'send',
      takes: { request: { title: 'запрос', type: 'request' } },
      risk: 'write',
      ai: { none: 'ИИ отправляет запросы и читает ответы через http_run' },
    },
  },
}
