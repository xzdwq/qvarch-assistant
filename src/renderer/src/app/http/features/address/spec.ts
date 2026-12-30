import { HTTP_METHODS } from '../../../../../../shared/http'
import { KV_SCHEMA, kvText, oneOf, rowsOf } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

/** The method, the address and its params. */
export const spec: HttpFeature = {
  order: 10,
  label: 'Адрес и параметры',
  words: ['адрес', 'параметры', 'url', 'query', 'params', 'метод'],
  about: 'метод, адрес, параметры адреса; {{переменные}} в них',
  requestTabs: [{ id: 'params', order: 10, label: 'Параметры', count: (r) => r.params.filter((x) => x.on && x.key).length }],
  ai: {
    guide: `Запрос: method, url, params. Поля http_save меняются по одному: чего нет в вызове, то остаётся.
- url — полный адрес с http(s); общий для стендов кусок — переменной: {{base}}/users/{{id}}.
- params — {имя: значение}, задаются целиком (прежние заменяются) и дописываются к адресу; значения кодируются сами.
- {{имя}} подставляется в адрес, параметры, заголовки, тело, авторизацию, проверки. Неизвестное имя остаётся как есть — запрос уйдёт с «{{имя}}» в адресе.`,
    request: {
      fields: { method: { type: 'string', enum: [...HTTP_METHODS] }, url: { type: 'string' }, params: KV_SCHEMA },
      apply: (r, a) => {
        if (a.method !== undefined) r.method = oneOf(HTTP_METHODS, a.method, 'Метод')
        if (a.url !== undefined) r.url = String(a.url).trim()
        if (a.params) r.params = rowsOf(a.params)
      },
      // (the method and the address — the request's first line)
      tell: (r) => (r.params.some((p) => p.key) ? ['Параметры:', ...kvText(r.params)].join('\n') : ''),
    },
  },
}
