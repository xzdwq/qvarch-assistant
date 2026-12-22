import { FORKS_PER_TURN } from '../../shared/agent/forkWork'
import { AI_TITLE_MAX } from '../../shared/agent/chatTitle'
import type { TurnRequest } from '../../shared/agent/turn'
import { CHAT_DOC_ACTIONS } from '../../shared/agent/chatDoc'
import type { McpTool } from '../mcp'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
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
            description: toolDoc({
              does: 'Отдать часть работы в форк этого чата (как субагенту): он получает весь разговор и задание и работает параллельно',
              when: 'независимая долгая часть (исследование, проверка, черновик) или пользователь просит «в форке»',
              returns: `ссылка на форк; его итог придёт сюда сообщением — в этом ходе его не дождаться, скажи пользователю, что отдал. Не больше ${FORKS_PER_TURN} за ход`,
            }),
            inputSchema: {
              type: 'object',
              properties: { task: { type: 'string', description: 'Что сделать и что вернуть' }, title: { type: 'string', description: 'Короткое имя форка (можно с эмодзи в начале)' } },
              required: ['task'],
            },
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
      description: toolDoc({ does: 'Переименовать этот чат', when: 'просят или тема явно сменилась' }),
      inputSchema: { type: 'object', properties: { title: { type: 'string', description: 'В начале можно одно эмодзи по теме' } }, required: ['title'] },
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
            description: toolDoc({
              does: 'Привязать к этому чату документы Блокнота — заметки и папки (их может быть несколько; пользователь видит их в шапке чата). Со следующего хода первая заметка — в контексте целиком, остальные и заметки папок — списком (note_read); итоги и описание пиши туда (doc_section / doc_edit)',
              not: 'заметки, созданной тобой из этого чата (note_create): она привязана уже. Ссылку на чат и папки компьютера в свойства заметки ставит приложение',
              returns: 'документы чата',
            }),
            inputSchema: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Путь заметки (папка/Имя) или имя; или путь папки Блокнота' },
                action: { type: 'string', enum: [...CHAT_DOC_ACTIONS], description: 'add (по умолчанию) — привязать path; remove — отвязать path; clear — отвязать всё' },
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
