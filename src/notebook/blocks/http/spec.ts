import type { RunnableBlockSpec } from '../../domain/blockSpec'
import { heightPerLine } from '../detectors'
import { HTTP_GUIDE } from './ai'
import { GRAPHQL } from './httpText'
import { BODILESS_METHODS, type HttpMethod } from '../../../shared/http'

/**
 * A new request block: its name, method and address, with the lines most requests need to fill in — the token
 * (`Authorization: Bearer {{ token }}`) and, for a method that sends one, a JSON body.
 */
function httpMd(name: string, method: string, url: string): string {
  const sendsBody = !BODILESS_METHODS.has(method.toUpperCase() as HttpMethod)
  const lines = [`${method} ${url}`, 'Authorization: Bearer {{ token }}', ...(sendsBody ? ['Content-Type: application/json', '', '{', '  ', '}'] : [])]
  return `\`\`\`http name=${name}\n${lines.join('\n')}\n\`\`\``
}

const graphqlMd = (name: string): string => `\`\`\`http name=${name}\n${GRAPHQL} https://\n\nquery {\n  \n}\n\`\`\``

/** An HTTP request run from the note (```http / ```rest); its answer published under its name. */
export const spec: RunnableBlockSpec<'http'> = {
  kind: 'http',
  title: 'HTTP-запрос',
  detect: { by: 'fence', matches: ({ info }) => info.lang === 'http' || info.lang === 'rest' },
  estimateHeight: heightPerLine(140, 20),
  runnable: true,
  chip: 'http',
  serialInLoop: false,
  test: false,
  rawEditable: true,
  ai: { guide: HTTP_GUIDE },
  commands: [
    {
      id: 'http',
      order: 30,
      group: 'run',
      title: 'HTTP-запрос',
      hint: 'Выполняется здесь; ответ доступен дальше по имени — {{имя.body}}',
      icon: 'api',
      words: ['http', 'запрос', 'request', 'api', 'rest', 'curl', 'get', 'post', 'put', 'patch', 'delete', 'fetch', 'url', 'эндпоинт', 'endpoint'],
      run: (c) => ({ kind: 'insertBlock', markdown: httpMd(c.freeName('resp'), 'GET', 'https://') }),
      // «@get https://…», «@post /api/items» — the request to that address
      withArg: {
        pattern: /^(get|post|put|patch|delete|head|options)\s+(\S+)\s*$/i,
        title: (m) => `HTTP: ${m[1].toUpperCase()} ${m[2]}`,
        run: (c, m) => ({ kind: 'insertBlock', markdown: httpMd(c.freeName('resp'), m[1].toUpperCase(), m[2]) }),
      },
    },
    {
      id: 'graphql',
      order: 31,
      group: 'run',
      title: 'GraphQL',
      hint: 'Запрос, переменные и схема сервера; вход — из встроенного браузера',
      icon: 'api',
      words: ['graphql', 'gql', 'mutation', 'схема'],
      run: (c) => ({ kind: 'insertBlock', markdown: graphqlMd(c.freeName('gql')) }),
    },
  ],
}
