import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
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

export function shellTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'ssh_sessions',
      touches: () => [{ kind: 'guide', op: 'read', ref: '', label: 'сессии SSH' }],
      access: 'read',
      description: toolDoc({
        does: 'Сохранённые сессии SSH пользователя; id сессии — в блок оболочки ```bash run ssh=<id> name=…',
        when: 'перед работой с сервером',
        returns: 'имя, user@host, папка, id (без паролей) и как писать блок оболочки и работать на сервере',
        rules: ['term.servers'],
      }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => {
        const list = c.sshSessions()
        const rows = list.length ? list.map((s) => `- ${s.name} — ${s.user}@${s.host}${s.port === 22 ? '' : `:${s.port}`}${s.folder ? ` (папка ${s.folder})` : ''} · id: ${s.id}`).join('\n') : 'Сессий нет — пользователь добавляет их в разделе «Терминал» → «Сессии».'
        return `${rows}\n\n${componentsGuide('shell')}`
      },
    },
  ]
}
