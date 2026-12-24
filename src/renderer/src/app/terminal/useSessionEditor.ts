import { ref } from 'vue'
import { SSH_OTHERS_VIA } from '@shared/ssh/api'
import { LOOPBACK, type PortForward } from '@shared/ssh/forwards'
import { SSH_DEFAULT_PORT, type SshSession, type SshSessionFields, type SshSessionInput } from '@shared/ssh/sessions'
import { remoteError } from '@shared/remoteError'

/** A port forward in the dialog: a port not typed yet is '', an address left empty — this computer / the server itself. */
export type ForwardDraft = Omit<PortForward, 'port' | 'toPort'> & { port: number | ''; toPort: number | '' }
/** A session in the dialog: its fields, the secrets typed ('' — keep the kept ones) and whether to forget the kept ones. */
export interface SessionDraft extends Omit<SshSessionFields, 'forwards'> {
  forwards: ForwardDraft[]
  password: string
  hasPassword: boolean
  forget: boolean
  passphrase: string
  hasPassphrase: boolean
  forgetPhrase: boolean
}

const NEW_SESSION: Omit<SessionDraft, 'folder' | 'forwards'> = {
  id: '',
  name: '',
  host: '',
  port: SSH_DEFAULT_PORT,
  user: '',
  startDir: '',
  followCwd: true,
  auth: 'password',
  keyFile: '',
  via: '',
  password: '',
  hasPassword: false,
  forget: false,
  passphrase: '',
  hasPassphrase: false,
  forgetPhrase: false,
}
export const newForward = (): ForwardDraft => ({ id: crypto.randomUUID(), dir: 'local', bind: '', port: '', toHost: '', toPort: '', auto: false })

function draftOf(s: SshSession): SessionDraft {
  const { lastUse: _lastUse, active: _active, ...fields } = s
  // (the loopback is what an empty address means: shown as the field's hint)
  const shown = (address: string) => (address === LOOPBACK ? '' : address)
  return { ...fields, forwards: s.forwards.map((f) => ({ ...f, bind: shown(f.bind), toHost: shown(f.toHost) })), password: '', forget: false, passphrase: '', forgetPhrase: false }
}
/** What to do with a kept secret: a new one typed — it; «forget» — none; nothing typed — the kept one stays. */
const secretOf = (typed: string, forget: boolean) => typed || (forget ? '' : undefined)
function inputOf(d: SessionDraft): SshSessionInput {
  return {
    id: d.id,
    name: d.name,
    folder: d.folder,
    host: d.host,
    port: Number(d.port),
    user: d.user,
    startDir: d.startDir,
    followCwd: d.followCwd,
    auth: d.auth,
    keyFile: d.keyFile,
    via: d.via,
    forwards: d.forwards.map((f) => ({ ...f, port: Number(f.port), toPort: Number(f.toPort) })),
    // (typed for a way of signing in that was switched off then — not sent)
    password: secretOf(d.auth === 'password' ? d.password : '', d.forget),
    passphrase: secretOf(d.auth === 'key' ? d.passphrase : '', d.forgetPhrase),
  }
}

/** The session dialog: a new one (in a folder), one edited or copied; saved in main (a bad one — its reason shown). */
export function useSessionEditor() {
  const editing = ref<SessionDraft>()
  const error = ref('')
  function show(d: SessionDraft): void {
    error.value = ''
    editing.value = d
  }
  const addSession = (folder = '') => show({ ...NEW_SESSION, folder, forwards: [] })
  const editSession = (s: SshSession) => show(draftOf(s))
  /** A copy of a session (without its secrets: typed anew). */
  const copySession = (s: SshSession) => show({ ...draftOf(s), id: '', name: `${s.name} (копия)`, hasPassword: false, hasPassphrase: false })

  async function saveSession(): Promise<void> {
    if (!editing.value) return
    const input = inputOf(editing.value)
    try {
      await window.qa.ssh('saveSession', input).catch((e: unknown) => {
        // (others connect through it: their way changes too — only when the person agrees)
        const why = remoteError(e)
        if (!why.startsWith(SSH_OTHERS_VIA)) throw e
        return confirm(`${why}. Сохранить?`) ? window.qa.ssh('saveSession', input, true) : undefined
      }).then((saved) => saved && (editing.value = undefined))
    } catch (e) {
      error.value = remoteError(e)
    }
  }
  /** (others connect through it — not deleted, thrown with the reason) */
  async function deleteSession(s: SshSession): Promise<void> {
    if (!confirm(`Удалить сессию «${s.name}»? Открытые вкладки останутся до закрытия.`)) return
    await window.qa.ssh('deleteSession', s.id).catch((e: unknown) => {
      throw new Error(remoteError(e))
    })
  }
  return { editing, error, addSession, editSession, copySession, saveSession, deleteSession }
}
