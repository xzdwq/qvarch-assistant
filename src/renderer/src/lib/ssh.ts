import { shallowRef } from 'vue'
import { needsPassword, needsSudo, SSH_NEEDS, type SecretAsk, type SecretGiven, type SshEventArgs } from '@shared/ssh/api'
import type { ForwardStatus } from '@shared/ssh/forwards'
import type { ServerStats } from '@shared/ssh/serverStats'
import type { SshSession } from '@shared/ssh/sessions'
import type { SecretKind } from '@shared/ssh/signIn'
import type { Transfer } from '@shared/ssh/transfers'
import { remoteError } from '@shared/remoteError'

/** The saved SSH sessions, the transfers and the port forwards (their state comes from main), shared by the terminal's parts. */
const sessions = shallowRef<SshSession[]>([])
const transfers = shallowRef<Transfer[]>([])
const forwards = shallowRef<ForwardStatus[]>([])
/** The servers' latest figures (session id → them; null — the server does not tell). */
const stats = shallowRef<Record<string, ServerStats | null>>({})
/** Connections that ended (session id → why), until the next one is made. */
export const sshClosed = shallowRef<Record<string, string>>({})
let started = false
function start(): void {
  if (started) return
  started = true
  void window.qa.ssh('sessions').then((l) => (sessions.value = l))
  void window.qa.ssh('transfers').then((l) => (transfers.value = l))
  void window.qa.ssh('forwards').then((l) => (forwards.value = l))
  window.qa.onSsh((...e: SshEventArgs) => SSH_EVENTS[e[0]](e[1] as never))
}
/** What each of SSH's news does here. */
const SSH_EVENTS: { [K in SshEventArgs[0]]: (p: Extract<SshEventArgs, [K, unknown]>[1]) => void } = {
  sessions: (l) => (sessions.value = l),
  transfers: (l) => (transfers.value = [...l]),
  forwards: (l) => (forwards.value = l),
  closed: ({ id, reason }) => (sshClosed.value = { ...sshClosed.value, [id]: reason }),
  stats: (s) => (stats.value = { ...stats.value, [s.id]: s.stats }),
}
export function useSshSessions() {
  start()
  return sessions
}
export function useSshTransfers() {
  start()
  return transfers
}
/** The port forwards that are on, or failed. */
export function useSshForwards() {
  start()
  return forwards
}

/** The servers' figures (see lib/serverStats: which one is watched). */
export function useSshStats() {
  start()
  return stats
}

/** The password, or the key's passphrase, asked for a session (the dialog shows it; answered — the promise settles). */
export const passwordAsk = shallowRef<{ session: SshSession; kind: SecretKind; reason: string; answer: (a?: { password: string; save: boolean }) => void }>()

/** sudo's password asked for (the dialog shows it; answered — the promise settles; `useSsh` — the kept SSH one). */
export const sudoAsk = shallowRef<{ session?: SshSession; what: string; reason: string; answer: (a?: { password: string; useSsh: boolean }) => void }>()

/**
 * A call made as root: sudo's password asked for as long as the server wants one (none given, or it did not fit),
 * the call made again after each answer. undefined — the person cancelled; any other failure is thrown.
 * `what` — what is done, said in the dialog.
 */
export async function withSudo<T>(id: string, what: string, fn: () => Promise<T>): Promise<T | undefined> {
  start()
  for (;;) {
    try {
      return await fn()
    } catch (e) {
      const msg = remoteError(e)
      if (!needsSudo(msg)) throw new Error(msg)
      const session = sessions.value.find((s) => s.id === id)
      const a = await new Promise<{ password: string; useSsh: boolean } | undefined>((answer) => (sudoAsk.value = { session, what, reason: msg, answer }))
      sudoAsk.value = undefined
      if (!a) return undefined
      await window.qa.ssh('sudoPassword', id, a.password, a.useSsh)
    }
  }
}

/** A password (or a key's passphrase) typed for a session (`save` — kept for next time). */
type TypedPassword = { password: string; save: boolean }
/** One asked in the terminal's dialog (its tabs and explorer: the dialog is in the terminal's pane). */
async function askInDialog(need: SecretAsk, reason: string): Promise<TypedPassword | undefined> {
  // (another session's, when the connection goes through it)
  const session = sessions.value.find((s) => s.id === need.sessionId)
  if (!session) throw new Error('Сессия не найдена')
  const ask = () => new Promise<TypedPassword | undefined>((answer) => (passwordAsk.value = { session, kind: need.kind, reason, answer })).finally(() => (passwordAsk.value = undefined))
  // (one dialog: a question that comes meanwhile waits for its turn)
  return (lastAsk = lastAsk.then(ask))
}
let lastAsk: Promise<TypedPassword | undefined> = Promise.resolve(undefined)

/**
 * A call over a session's connection: it broke and needs a password to be made again — asked for, the call made once
 * more. undefined — the person cancelled; any other failure is thrown in plain words.
 */
export async function withConnected<T>(id: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    const msg = remoteError(e)
    if (!needsPassword(msg)) throw new Error(msg)
  }
  // (a tab's several calls that broke together ask for the password once)
  let made = connecting.get(id)
  if (!made) {
    made = ensureConnected(id).finally(() => connecting.delete(id))
    connecting.set(id, made)
  }
  return (await made) ? await fn() : undefined
}
const connecting = new Map<string, Promise<boolean>>()

/**
 * A session's connection made, a password or a key's passphrase asked for as long as one is needed (none kept, or it
 * did not fit; the session's own, or of one it goes through): true — connected; false — the person cancelled. Any
 * other failure (no network, the server's key refused) is thrown.
 * `ask` — where it is asked (a notebook block asks in itself); by default — the terminal's dialog.
 */
export async function ensureConnected(id: string, ask?: (reason: string) => Promise<TypedPassword | undefined>): Promise<boolean> {
  start()
  let given: SecretGiven[] = []
  for (;;) {
    const need = await window.qa.ssh('connect', id, given).catch((e: unknown) => {
      throw new Error(remoteError(e))
    })
    if (!need) {
      if (sshClosed.value[id]) {
        const { [id]: _gone, ...rest } = sshClosed.value
        sshClosed.value = rest
      }
      return true
    }
    const reason = `${SSH_NEEDS[need.kind]}: ${need.reason}`
    const a = await (ask ? ask(reason) : askInDialog(need, reason))
    if (!a) return false
    given = [...given.filter((g) => g.sessionId !== need.sessionId || g.kind !== need.kind), { sessionId: need.sessionId, kind: need.kind, value: a.password, save: a.save }]
  }
}
