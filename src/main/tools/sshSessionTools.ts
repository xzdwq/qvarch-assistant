import { addressOf } from '../../shared/ssh/sessions'
import { sessionEditRisky, sessionFromAgent } from '../../shared/ssh/sessionEdit'
import { FORWARD_DIR_INFO, FORWARD_DIRS } from '../../shared/ssh/forwards'
import { SSH_AUTH_INFO, SSH_AUTHS } from '../../shared/ssh/signIn'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { str } from './toolArgs'
import type { ToolModule } from './toolModule'

/** The saved SSH sessions made, changed and deleted (their secrets are the person's: never taken, never told). */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'создание и настройка SSH-сессий',
  tools: sshSessionTools,
  rules: [{ id: 'term.sshSecrets', text: 'Пароль сервера и фразу ключа не спрашивай и не передавай: их спросит окно приложения при первом подключении.' }],
}

const text = (description: string) => ({ type: 'string', description })
const options = (list: readonly string[], info: Record<string, { hint: string }>) => list.map((x) => `${x} — ${info[x].hint}`).join('; ')

export function sshSessionTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'ssh_session_save',
      access: 'write',
      risk: (a) => (sessionEditRisky(a) ? 'risky' : 'write'),
      description: toolDoc({
        does: 'Создать сессию SSH в терминале или изменить существующую (изменение — после подтверждения пользователя)',
        when: 'пользователь просит добавить сервер',
        returns: 'адрес и id сессии',
        rules: ['term.sshSecrets'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          id: text('Изменить существующую (ssh_sessions), передавая только то, что меняется; без id — новая, нужны host и user'),
          host: text('Адрес сервера'),
          user: text('Пользователь на сервере'),
          port: { type: 'number', description: 'По умолчанию 22' },
          name: text('Название; нет — user@host'),
          folder: text('Папка в дереве сессий: Работа/Серверы'),
          auth: { type: 'string', enum: [...SSH_AUTHS], description: `${options(SSH_AUTHS, SSH_AUTH_INFO)}. По умолчанию key, если дан keyFile, иначе password` },
          keyFile: text('Полный путь закрытого ключа на этом компьютере (сам ключ не передавать)'),
          startDir: text('Папка, с которой открываются файлы сервера; пусто — домашняя'),
          via: text('id сессии, через сервер которой подключаться; пустая строка — напрямую'),
          forwards: {
            type: 'array',
            description: 'Пробросы портов целиком (заменяют прежние)',
            items: {
              type: 'object',
              properties: {
                dir: { type: 'string', enum: [...FORWARD_DIRS], description: options(FORWARD_DIRS, FORWARD_DIR_INFO) },
                bind: text('Какой адрес слушать, по умолчанию 127.0.0.1'),
                port: { type: 'number', description: 'Какой порт слушать' },
                toHost: text('Куда ведёт, по умолчанию 127.0.0.1'),
                toPort: { type: 'number' },
                auto: { type: 'boolean', description: 'Включать вместе с подключением' },
              },
              required: ['port', 'toPort'],
            },
          },
          sure: { type: 'boolean', description: 'Сменить адрес, хотя через сессию подключаются другие, — только когда пользователь согласился' },
        },
      },
      run: async (a) => {
        const { input, was, forgets } = sessionFromAgent(a, c.sshSessions())
        const s = c.saveSshSession(input, a.sure === true)
        const secret = forgets ? '\nАдрес изменён — сохранённый пароль забыт, окно спросит его при подключении' : s.auth === 'password' && !s.hasPassword ? '\nПароль пользователь введёт в окне при первом подключении' : ''
        return `${was ? 'Изменена' : 'Создана'} сессия «${s.name}» — ${addressOf(s)} · id: ${s.id}${secret}`
      },
    },
    {
      name: 'ssh_session_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить сохранённую сессию SSH вместе с её паролем — после подтверждения пользователя; открытые вкладки остаются' }),
      inputSchema: { type: 'object', properties: { id: text('id сессии (ssh_sessions)') }, required: ['id'] },
      run: async (a) => {
        const id = str(a.id, 'id', 100)
        const s = c.sshSessions().find((x) => x.id === id)
        if (!s) throw new Error(`Нет сессии ${id} — ssh_sessions`)
        c.deleteSshSession(id)
        return `Удалена сессия «${s.name}» — ${addressOf(s)}`
      },
    },
  ]
}
