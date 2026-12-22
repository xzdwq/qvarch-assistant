import { FORKS_PER_TURN } from '../../shared/agent/forkWork'
import { AI_TITLE_MAX } from '../../shared/agent/chatTitle'
import type { TurnRequest } from '../../shared/agent/turn'
import { CHAT_DOC_ACTIONS } from '../../shared/agent/chatDoc'
import type { McpTool } from '../mcp'
import type { TurnDoc } from './turnTools'

/** The note of the chat's ones that `want` names (its path, or its name). */
const boundNote = (docs: readonly string[], want: string): string | undefined => {
  const w = want.replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase()
  return docs.find((p) => {
    const q = p.replace(/\.md$/i, '').toLowerCase()
    return q === w || q.split('/').pop() === w.split('/').pop()
  })
}

/**
 * The agent's own chat in its hands (the owner's turns only — the tools are `run`, no one else's call gets them): work
 * sent into a fork (a sub-agent's: in parallel, its result back here), the chat's name, a panel chat's document (a note
 * bound while the chat has none becomes the turn's document at once).
 */
export function chatTools(req: TurnRequest, ui: <T>(op: string, args: Record<string, unknown>) => Promise<T>, turnDoc: TurnDoc = {}): McpTool[] {
  let forks = 0
  return [
    // (a fork's work sends no forks of its own: one level)
    ...(req.forked
      ? []
      : [
          {
            name: 'chat_fork',
            access: 'run' as const,
            description: `Отдать часть работы в форк этого чата (как субагенту): форк получает весь разговор и задание, работает параллельно, его итог со ссылкой придёт сюда сообщением. Для независимой долгой части (исследование, проверка, черновик) или когда пользователь просит «в форке». task — что сделать и что вернуть, title — короткое имя форка (можно с эмодзи в начале). Не больше ${FORKS_PER_TURN} за ход; дождаться итога в этом ходе нельзя — скажи пользователю, что отдал.`,
            inputSchema: { type: 'object', properties: { task: { type: 'string' }, title: { type: 'string' } }, required: ['task'] },
            run: async (a: Record<string, unknown>) => {
              const task = typeof a.task === 'string' ? a.task.trim() : ''
              if (!task) throw new Error('Нужен параметр task')
              if (forks >= FORKS_PER_TURN) throw new Error(`За ход — не больше ${FORKS_PER_TURN} форков`)
              forks++
              const title = typeof a.title === 'string' ? a.title.slice(0, AI_TITLE_MAX) : undefined
              const f = await ui<{ id: string; title: string }>('forkWork', { room: req.room, agent: req.agent, task: task.slice(0, 8000), ...(title ? { title } : {}) })
              return `Форк «${f.title}» работает: qvarch://chat/${f.id} — итог придёт в этот чат`
            },
          },
        ]),
    {
      name: 'chat_rename',
      access: 'run',
      description: 'Переименовать этот чат (когда просят или тема явно сменилась). В начале можно одно эмодзи по теме.',
      inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] },
      run: async (a) => {
        const title = typeof a.title === 'string' ? a.title.trim().slice(0, AI_TITLE_MAX) : ''
        if (!title) throw new Error('Нужен параметр title')
        await ui('chatRename', { room: req.room, title })
        return `Чат назван «${title}»`
      },
    },
    // (a chat of the panel only: a chat in a note has that note as its document)
    ...(req.surface === 'app'
      ? [
          {
            name: 'chat_doc',
            access: 'run' as const,
            description:
              'Документы этого чата в Блокноте — заметки и папки (у чата их может быть несколько, у заметки — несколько чатов). Со следующего хода первая заметка в контексте целиком, остальные и заметки папок — списком (читать note_read); итоги и описание пиши туда (doc_section / doc_edit). Заметка получает ссылку на чат (chats) и папки компьютера чата (dirs) в свойствах — это делает приложение; заметка, созданная тобой из этого чата (note_create), привязана уже. action: add — привязать path (существующую заметку или папку Блокнота), remove — отвязать path, clear — отвязать всё. Пользователь видит документы в шапке чата и над перепиской.',
            inputSchema: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Путь заметки (папка/Имя) или имя; или путь папки Блокнота' },
                action: { type: 'string', enum: [...CHAT_DOC_ACTIONS], description: 'add (по умолчанию) | remove | clear' },
              },
            },
            run: async (a: Record<string, unknown>) => {
              const action = CHAT_DOC_ACTIONS.find((x) => x === a.action) ?? 'add'
              const want = typeof a.path === 'string' ? a.path.trim() : ''
              if (action !== 'clear' && !want) return 'Нужен path — заметка или папка (отвязать всё — action: clear)'
              const has = await ui<{ home?: string; docs: string[]; folders: string[] }>('chatDoc', { room: req.room, path: want, action })
              const list = [...(has.home ? [`[[${has.home.replace(/\.md$/i, '')}]] (чат создан в ней)`] : []), ...has.docs.map((p) => `[[${p.replace(/\.md$/i, '')}]]`), ...has.folders.map((f) => `папка «${f}»`)]
              if (!list.length) return 'У чата больше нет документов'
              // (a chat with no document yet: the note bound now is the turn's document at once — its tools, its memory, its journal)
              const adopted = action === 'add' && !turnDoc.path ? boundNote(has.docs, want) : undefined
              if (adopted) turnDoc.path = adopted
              return `Документы чата: ${list.join(', ')} — в контексте со следующего хода.${adopted ? ` [[${adopted.replace(/\.md$/i, '')}]] — документ чата уже в этом ходе: doc_section / doc_edit пишут в него; запиши в его память (doc_memory) цель работы и договорённости.` : ' В этом ходе пиши в них note_write / doc_edit.'}`
            },
          },
        ]
      : []),
  ]
}
