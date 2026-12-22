import { termLine, termTail } from '../../shared/shell/termText'
import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { commandOutput } from '../terminal/shellIntegration'

const READ_LINES = 80
const READ_MAX = 400
const WAIT_SEC = 20
const WAIT_MAX = 120
const POLL_MS = 300
const TERM_ID = { type: 'string', description: 'Терминал (term_list)' } as const

/** The app's terminals: a command run now, its output read. */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'терминалы: команды и вывод',
  tools: termTools,
  rules: [{ id: 'term.run', text: 'Команда сейчас — term_run в терминале приложения (с подтверждением, пользователь её видит); вывод — term_read.' }],
}

/**
 * The app's terminals (the section and its bottom panel): the open ones, their output read, a command run in one (a
 * new one made when none named) — the person's yes first; the terminal is shown, the agent waits for the prompt; a
 * terminal closed (one still running a command — after a yes).
 */
export function termTools(c: ToolCtx): McpTool[] {
  const term = () => {
    const t = c.terminals()
    if (!t) throw new Error('Терминалы недоступны')
    return t
  }
  const sessionOf = (id: string) => {
    const s = term().list().find((x) => x.id === id)
    if (!s) throw new Error(`Нет терминала ${id} — term_list`)
    return s
  }
  return [
    {
      name: 'term_list',
      access: 'read',
      description: toolDoc({ does: 'Открытые терминалы приложения (раздел «Терминал» и панель внизу)', returns: 'id, имя, папка или SSH-сервер, занят ли командой' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => term().list().map(termLine).join('\n') || 'Терминалов нет',
    },
    {
      name: 'term_read',
      access: 'read',
      description: toolDoc({ does: 'Последние строки вывода терминала', when: 'дочитать долгую команду после term_run', returns: 'вывод текстом' }),
      inputSchema: { type: 'object', properties: { id: TERM_ID, lines: { type: 'number', description: `Сколько, по умолчанию ${READ_LINES}` } }, required: ['id'] },
      run: async (a) => {
        const s = sessionOf(str(a.id, 'id', 100))
        return `${termLine(s)}\n${termTail(term().replay(s.id).buf, Math.min(READ_MAX, Math.max(1, Number(a.lines) || READ_LINES)))}`
      },
    },
    {
      name: 'term_close',
      access: 'run',
      // (a command still running is lost — the person's yes first, as the close button asks)
      risk: (a) => (term().list().find((x) => x.id === String(a.id ?? ''))?.busy ? 'risky' : 'write'),
      description: toolDoc({ does: 'Закрыть терминал приложения; идёт команда — после подтверждения пользователя' }),
      inputSchema: { type: 'object', properties: { id: TERM_ID }, required: ['id'] },
      run: async (a) => {
        const s = sessionOf(str(a.id, 'id', 100))
        term().kill(s.id)
        return `Закрыт: ${termLine(s)}`
      },
    },
    {
      name: 'term_run',
      access: 'run',
      risk: 'risky',
      description: toolDoc({
        does: 'Выполнить команду в терминале приложения (PowerShell; на SSH-вкладке — оболочка сервера) — после подтверждения пользователя; терминал ему показывается',
        returns: 'вывод, когда команда закончилась или вышло время ожидания (долгую дочитать — term_read)',
        rules: ['term.run'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          id: { ...TERM_ID, description: 'Терминал (term_list); без него — новый' },
          cwd: { type: 'string', description: 'Папка нового терминала' },
          wait: { type: 'number', description: `Сколько ждать окончания, сек (по умолчанию ${WAIT_SEC}, до ${WAIT_MAX})` },
        },
        required: ['command'],
      },
      run: async (a) => {
        const command = str(a.command, 'command', 8000).replace(/\r?\n$/, '')
        const id = opt(a.id)
        const s = id ? sessionOf(id) : await term().create(opt(a.cwd))
        if (s.exited !== undefined) throw new Error(`Терминал ${s.id} завершён — нужен другой (term_list) или новый`)
        if (s.busy) throw new Error(`Терминал ${s.id} занят командой — подожди (term_read) или возьми другой`)
        await c.ui('termShow', { id: s.id }).catch(() => undefined)
        // (the output counted from the start: the kept buffer drops its oldest part; of it — the command's own, not
        // the typing's echo and the shell's suggestions)
        const from = term().replay(s.id).upto
        term().write(s.id, `${command}\r`)
        const until = Date.now() + Math.min(WAIT_MAX, Math.max(1, Number(a.wait) || WAIT_SEC)) * 1000
        // (the prompt back — the command is over; a shell that tells no prompt is waited for the whole time)
        await new Promise((r) => setTimeout(r, POLL_MS))
        while (Date.now() < until && term().list().find((x) => x.id === s.id)?.busy) await new Promise((r) => setTimeout(r, POLL_MS))
        const now = term().list().find((x) => x.id === s.id)
        const r = term().replay(s.id)
        const out = termTail(commandOutput(r.buf.slice(Math.max(0, r.buf.length - (r.upto - from)))), READ_MAX)
        return `${now ? termLine(now) : `Терминал ${s.id} закрыт`}${now?.busy ? '\n(ещё выполняется — дочитать: term_read)' : ''}\n${out || '(вывода нет)'}`
      },
    },
  ]
}
