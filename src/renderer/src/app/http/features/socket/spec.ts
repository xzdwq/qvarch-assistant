import type { HttpRequest } from '../../../../../../shared/http'
import { UNWATCHED_SOCKET_SEC } from '../../../../../../shared/httpOptions'
import { isSocketRequest, newSocket, type SocketMessage } from '../../../../../../shared/httpSocket'
import type { HttpFeature } from '../../httpFeature'

const text = { type: 'string' }
interface SocketArg {
  protocols?: unknown
  messages?: unknown
}
/** (a message given as a text or an object is one sent at once) */
function messageOf(v: unknown): SocketMessage {
  const said = (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x))
  const own = v && typeof v === 'object' && 'text' in v ? (v as { text: unknown; auto?: unknown }) : undefined
  return own ? { text: said(own.text), auto: own.auto !== false } : { text: said(v), auto: true }
}
function applySocket(r: HttpRequest, a: SocketArg): void {
  const s = r.socket ?? newSocket()
  if (a.protocols !== undefined) s.protocols = Array.isArray(a.protocols) ? a.protocols.join(', ') : String(a.protocols ?? '')
  if (a.messages !== undefined) {
    if (!Array.isArray(a.messages)) throw new Error('socket.messages — список: [{text, auto}]')
    s.messages = a.messages.map(messageOf)
  }
  r.socket = s
}
function tellSocket({ socket }: HttpRequest): string {
  if (!socket || (!socket.protocols && !socket.messages.length)) return ''
  return ['WebSocket:', ...(socket.protocols ? [`  подпротоколы: ${socket.protocols}`] : []), ...socket.messages.map((m) => `  ${m.auto ? 'сразу' : 'вручную'}: ${m.text}`)].join('\n')
}

/** WebSocket: a request whose address is ws:// or wss:// — its subprotocols, the messages it sends. */
export const spec: HttpFeature = {
  order: 48,
  label: 'WebSocket',
  words: ['websocket', 'сокет', 'ws', 'wss', 'сообщения'],
  about: 'соединение ws:// и wss://: отправка сообщений, лента ответов',
  requestTabs: [{ id: 'socket', order: 45, label: 'Сообщения', count: (r) => r.socket?.messages.length ?? 0, shown: isSocketRequest, prepare: (r) => void (r.socket ??= newSocket()) }],
  ai: {
    guide: `Запрос становится WebSocket по адресу: url — ws://… или wss://…; метод и тело тогда не действуют, заголовки, авторизация и options — как обычно.
- socket: {protocols: «a, b», messages: [{text, auto}]}. auto (по умолчанию да) — уйдёт само при подключении, по порядку; false — заготовка, её отправляет пользователь кнопкой. {{переменные}} подставляются.
- http_run открывает соединение, отправляет эти сообщения и слушает: пока сервер не закроет, не выйдет options.streamSec (по умолчанию ${UNWATCHED_SOCKET_SEC} с) или не придёт options.streamMax сообщений. Ждёшь один ответ — ставь streamMax 1. Писать в открытое соединение по ходу разговора ты не можешь.
- Сообщения могут менять данные сервера: отправляй только то, о чём просил пользователь.`,
    request: {
      fields: { socket: { type: 'object', properties: { protocols: text, messages: { type: 'array', items: { type: 'object', properties: { text, auto: { type: 'boolean' } } } } } } },
      apply: (r, a) => void (a.socket && applySocket(r, a.socket as SocketArg)),
      tell: tellSocket,
    },
  },
}
