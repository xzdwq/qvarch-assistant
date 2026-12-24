import type { AnyAuthMethod, AuthHandlerMiddleware, ParsedKey } from 'ssh2'
import { SignInSteps, type SignIn, type SignInEnd, type SshAuth } from '../../shared/ssh/signIn'
import type { AgentKey } from './sshAgent'

/** What a session signs in with: only its own server gets it. */
export interface Credentials {
  auth: SshAuth
  user: string
  key?: ParsedKey
  agentKeys?: AgentKey[]
  /** The password, taken when the server wants one (none — undefined: the person is asked). */
  password: () => string | undefined
}
export interface SignInNews {
  /** The server wants the password and there is none (`second` — after a key it accepted). */
  passwordNeeded(second: boolean): void
  ended(why: SignInEnd): void
  /** An agent signs: it may be asking the person, who takes their time. */
  signing(on: boolean): void
}

/** ssh2's sign-in driven by the session's steps: each method with the session's own key, agent, password. */
export function signInHandler(c: Credentials, news: SignInNews): AuthHandlerMiddleware {
  const steps = new SignInSteps(c.auth, c.agentKeys?.length)
  const agentKeys = [...(c.agentKeys ?? [])]
  let agentKey: AgentKey | undefined
  const withPassword = (method: (password: string) => AnyAuthMethod) => {
    const p = c.password()
    if (p === undefined) news.passwordNeeded(steps.accepted)
    return p === undefined ? undefined : method(p)
  }
  const username = c.user
  const METHODS: Record<SignIn, () => AnyAuthMethod | undefined> = {
    none: () => ({ type: 'none', username }),
    publickey: () => c.key && { type: 'publickey', username, key: c.key as never },
    agent: () => {
      agentKey = agentKeys.shift()
      news.signing(true)
      return agentKey && { type: 'agent', username, agent: agentKey.agent }
    },
    password: () => withPassword((password) => ({ type: 'password', username, password })),
    // the server asks questions instead of plain password sign-in: each one is the password
    'keyboard-interactive': () => withPassword((password) => ({ type: 'keyboard-interactive', username, prompt: (_name, _instr, _lang, prompts, finish) => finish(prompts.map(() => password)) })),
  }
  return (offered, partial, next) => {
    news.signing(false)
    const step = steps.next(offered, partial, agentKey?.signed)
    agentKey = undefined
    if (!step) return news.ended(steps.end!)
    const method = METHODS[step]()
    if (method) next(method)
  }
}
