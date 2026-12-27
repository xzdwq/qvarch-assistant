import { buildHeaders, buildUrl, type HttpRequest, type HttpSettings } from './http'
import { autoMessages, protocolList, socketText } from './httpSocket'

/** A WebSocket request written as code: JavaScript (the `ws` package) and Python (`websockets`), the variables filled in. */
type Vars = Record<string, string>
/** (a JSON string literal is one in both languages) */
const str = (s: string): string => JSON.stringify(s)

function partsOf(r: HttpRequest, vars: Vars, settings?: HttpSettings) {
  return {
    url: str(buildUrl(r, vars)),
    protocols: protocolList(r.socket?.protocols ?? '').map(str),
    headers: buildHeaders({ ...r, body: { ...r.body, mode: 'none' } }, vars, settings).map(([k, v]) => `${str(k)}: ${str(v)},`),
    messages: autoMessages(r).map((m) => str(socketText(m, vars))),
    verify: r.options?.verify !== false,
  }
}
export function toSocketJs(r: HttpRequest, vars: Vars, settings?: HttpSettings): string {
  const { url, protocols, headers, messages, verify } = partsOf(r, vars, settings)
  return [
    "import WebSocket from 'ws'",
    '',
    `const socket = new WebSocket(${url}, [${protocols.join(', ')}], {`,
    ...(headers.length ? ['  headers: {', ...headers.map((h) => `    ${h}`), '  },'] : []),
    ...(verify ? [] : ['  rejectUnauthorized: false,']),
    '})',
    "socket.on('open', () => {",
    ...messages.map((m) => `  socket.send(${m})`),
    '})',
    "socket.on('message', (data) => console.log(data.toString()))",
    "socket.on('close', (code, reason) => console.log('closed', code, reason.toString()))",
    "socket.on('error', console.error)",
  ].join('\n')
}
export function toSocketPython(r: HttpRequest, vars: Vars, settings?: HttpSettings): string {
  const { url, protocols, headers, messages, verify } = partsOf(r, vars, settings)
  return [
    'import asyncio',
    ...(verify ? [] : ['import ssl']),
    'import websockets',
    '',
    'async def main():',
    ...(verify ? [] : ['    context = ssl.create_default_context()', '    context.check_hostname = False', '    context.verify_mode = ssl.CERT_NONE']),
    '    async with websockets.connect(',
    `        ${url},`,
    ...(protocols.length ? [`        subprotocols=[${protocols.join(', ')}],`] : []),
    ...(headers.length ? ['        additional_headers={', ...headers.map((h) => `            ${h}`), '        },'] : []),
    ...(verify ? [] : ['        ssl=context,']),
    '    ) as socket:',
    ...messages.map((m) => `        await socket.send(${m})`),
    '        async for message in socket:',
    '            print(message)',
    '',
    'asyncio.run(main())',
  ].join('\n')
}
