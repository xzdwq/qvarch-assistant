import { readdirSync } from 'node:fs'
import type { BaseAgent, ParsedKey, SignCallback, SigningRequestOptions } from 'ssh2'

const PIPES = '\\\\.\\pipe\\'
/** The agent of Windows' own OpenSSH, and Pageant's pipe (since 0.75; its name ends with the user and a hash). */
const AGENT_PIPE = /^(openssh-ssh-agent$|pageant\.)/i

/** The pipes agents listen on now: SSH_AUTH_SOCK's (when it is a pipe) first, then the known ones. */
export function agentPipes(authSock = process.env.SSH_AUTH_SOCK, names = pipeNames()): string[] {
  const own = authSock?.replace(/\//g, '\\')
  return [...new Set([...(own?.toLowerCase().startsWith(PIPES) ? [own] : []), ...names.filter((n) => AGENT_PIPE.test(n)).map((n) => PIPES + n)])]
}
function pipeNames(): string[] {
  try {
    return readdirSync(PIPES)
  } catch {
    return []
  }
}

/** A key of an agent, tried alone (`signed` — the agent signed with it: the server knew the key). */
export interface AgentKey {
  agent: BaseAgent
  signed: boolean
}

/** The keys of the agents running (the same key once); none runs, or none has a key — why. */
export async function agentKeys(pipes = agentPipes()): Promise<AgentKey[]> {
  const { BaseAgent, OpenSSHAgent } = await import('ssh2')
  /** One key of an agent as an agent of its own: ssh2 would go on to the next key after one the server took. */
  class OneKey extends BaseAgent<ParsedKey> implements AgentKey {
    readonly agent = this
    signed = false
    constructor(
      private readonly from: InstanceType<typeof OpenSSHAgent>,
      private readonly key: ParsedKey,
    ) {
      super()
    }
    override getIdentities(cb: (e: Error | undefined, keys?: ParsedKey[]) => void): void {
      cb(undefined, [this.key])
    }
    override sign(pubKey: ParsedKey, data: Buffer, options: SigningRequestOptions | SignCallback, cb?: SignCallback): void {
      const done = typeof options === 'function' ? options : cb
      this.from.sign(pubKey, data, typeof options === 'function' ? {} : options, (e, signature) => {
        this.signed = !e
        done?.(e, signature)
      })
    }
  }
  const found: AgentKey[] = []
  const seen = new Set<string>()
  let running = 0
  for (const pipe of pipes) {
    const agent = new OpenSSHAgent(pipe)
    const keys = await new Promise<ParsedKey[] | undefined>((ok) => agent.getIdentities((e, list) => ok(e ? undefined : ((list ?? []) as ParsedKey[]))))
    if (!keys) continue
    running++
    for (const k of keys) {
      const id = k.getPublicSSH().toString('base64')
      if (seen.has(id)) continue
      seen.add(id)
      found.push(new OneKey(agent, k))
    }
  }
  if (!running) throw new Error('Агент SSH не запущен: включите службу Windows «OpenSSH Authentication Agent» или Pageant (0.75 и новее)')
  if (!found.length) throw new Error('В агенте SSH нет ключей: добавьте ключ (ssh-add) и подключитесь ещё раз')
  return found
}
