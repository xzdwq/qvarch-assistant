import type { HttpRequest } from './http'
import { fill, fillJson } from './httpFill'

/** A WebSocket request: one whose address is `ws://…` or `wss://…`. What it sends — here. */
export interface HttpSocket {
  /** The subprotocols offered to the server, comma separated. */
  protocols: string
  messages: SocketMessage[]
}
export interface SocketMessage {
  text: string
  /** Sent by itself, in order, once the connection is open. */
  auto: boolean
}
type Vars = Record<string, string>

export const newSocket = (): HttpSocket => ({ protocols: '', messages: [] })
/** What the tree and the history show in the method's place. */
export const SOCKET_METHOD = 'WS'
export const SOCKET_COLOR = 'var(--cyan-text)'

export const isSocketUrl = (url: string): boolean => /^wss?:\/\//i.test(url.trim())
/** (the scheme may come from a variable) */
export const isSocketRequest = (r: Pick<HttpRequest, 'url'>, vars: Vars): boolean => isSocketUrl(fill(r.url, vars))
/** The HTTP address of the same place: cookies are kept by it. */
export const httpUrlOf = (url: string): string => url.replace(/^ws/i, 'http')

/** A message as it goes: the variables filled — inside JSON's strings escaped. */
export const socketText = (text: string, vars: Vars): string => (/^\s*[[{]/.test(text) ? fillJson(text, vars) : fill(text, vars))
/** The messages sent by themselves (empty ones — not). */
export const autoMessages = (r: Pick<HttpRequest, 'socket'>): string[] => (r.socket?.messages ?? []).filter((m) => m.auto && m.text.trim()).map((m) => m.text)
export const protocolList = (protocols: string): string[] => [...new Set(protocols.split(',').map((p) => p.trim()).filter(Boolean))]
