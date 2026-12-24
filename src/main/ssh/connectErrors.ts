import type { SignInEnd, SshAuth } from '../../shared/ssh/signIn'

/** Why a connection was not made, in plain words. */

/** A network error by its code (the rest — as ssh2 says it). */
const NET_ERRORS: Record<string, string> = {
  ECONNREFUSED: 'сервер отказал в подключении (порт закрыт или SSH не запущен)',
  ENOTFOUND: 'хост не найден',
  EAI_AGAIN: 'хост не найден (нет DNS)',
  ETIMEDOUT: 'сервер не ответил вовремя',
  EHOSTUNREACH: 'хост недоступен',
  ECONNRESET: 'соединение сброшено',
}
export function connectError(e: unknown): Error {
  const err = e as Error & { code?: string; level?: string }
  if (err.level === 'agent') return new Error('Не удалось подключиться: агент SSH не подписал вход')
  return new Error(`Не удалось подключиться: ${(err.code && NET_ERRORS[err.code]) || err.message}`)
}

const WANTS_MORE = 'сервер просит ещё один способ входа, которого у сессии нет'
/** A sign-in with nothing left to try, by the way the session signs in (a refused password is asked for instead). */
export const SIGN_IN_ENDED: Record<Exclude<SignInEnd, 'passwordRefused'>, Record<SshAuth, string>> = {
  notOffered: { password: 'сервер не принимает вход по паролю', key: 'сервер не принимает вход по ключу', agent: 'сервер не принимает вход по ключу' },
  keyRefused: { password: 'сервер не принял вход', key: 'сервер не принял ключ — проверьте файл и что открытый ключ добавлен на сервер', agent: 'сервер не принял ни один ключ агента SSH' },
  wantsMore: { password: WANTS_MORE, key: WANTS_MORE, agent: WANTS_MORE },
}

/** The protocol's reason of a refused channel: the server forbids it. */
const PROHIBITED = 1
/** A connection from the server to `to` that did not come out. */
export function hopError(e: Error, to: string): string {
  return (e as Error & { reason?: number | string }).reason === PROHIBITED ? 'сервер запрещает перенаправление соединений (AllowTcpForwarding)' : `сервер не смог подключиться к ${to}`
}
