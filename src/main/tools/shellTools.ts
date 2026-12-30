import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { forwardText } from '../../shared/ssh/forwards'
import { addressOf, type SshSession } from '../../shared/ssh/sessions'
import { SSH_AUTH_INFO } from '../../shared/ssh/signIn'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { componentsGuide } from '../../notebook/blocks/catalog'

/**
 * The servers the person keeps sessions for (no passwords ever). The answer carries the shell block's guide — how a
 * server is worked on (only reading until allowed) is what the AI reads right before acting.
 */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'SSH-сессии',
  tools: shellTools,
  rules: [{ id: 'term.servers', text: 'Серверы: блок ```powershell / ```bash run (по SSH — ssh=<id> из ssh_sessions); без явного разрешения в этом разговоре — только чтение и проверки.' }],
}

/** A session in a line: where, how it signs in, through what, its forwards. */
const sessionLine = (s: SshSession, all: readonly SshSession[]) =>
  [
    `- ${s.name} — ${addressOf(s)}${s.folder ? ` (папка ${s.folder})` : ''} · id: ${s.id}`,
    `вход: ${SSH_AUTH_INFO[s.auth].label.toLowerCase()}${s.keyFile ? ` ${s.keyFile}` : ''}`,
    s.via && `через: ${all.find((x) => x.id === s.via)?.name ?? s.via}`,
    s.forwards.length && `пробросы: ${s.forwards.map((f) => `${f.dir} ${forwardText(f)}${f.auto ? ' (с подключением)' : ''}`).join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ')

export function shellTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'ssh_sessions',
      touches: () => [{ kind: 'guide', op: 'read', ref: '', label: 'сессии SSH' }],
      access: 'read',
      description: toolDoc({
        does: 'Сохранённые сессии SSH пользователя; id сессии — в блок оболочки ```bash run ssh=<id> name=…',
        when: 'перед работой с сервером',
        returns: 'имя, user@host, папка, id, способ входа, пробросы (без паролей) и как писать блок оболочки и работать на сервере',
        rules: ['term.servers'],
      }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = c.sshSessions()
        const rows = list.length ? list.map((s) => sessionLine(s, list)).join('\n') : 'Сессий нет — добавить: ssh_session_save.'
        return `${rows}\n\n${componentsGuide('shell')}`
      },
    },
  ]
}
