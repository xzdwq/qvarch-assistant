import { LINK_GUIDE } from '../notebook/links'
import { PRIVATE_BLOCKS } from '../notebook/kbChunks'
import { memoryForAgent, type DocMemory } from './docAi'

/**
 * What an agent is given for a turn: the note the chat is in, what the note links to, what lies beside it, and the
 * discussion — read as the reasoning around a question, not as roles: people and agents alike, «Name: text». The
 * question is the message that called the agent. Built anew each turn, within a size the model takes.
 */

/** A message of the discussion as the agent reads it. */
export interface PackMessage {
  name: string
  text: string
  /** Its attachment in a line («📎 SQL «rows», 120 строк»). */
  attach?: string
  /** Its place in the room (the summary of the history says up to which it folded). */
  seq?: number
}
/** A link of the note, said in a line: what it is and what it points to. */
export interface PackLink {
  raw: string
  /** «заметка «Аналитика/Требования.md»», «задача «…», статус …», «не найдено». */
  says: string
}
export interface PackInput {
  agentName: string
  /** Its owner's name (whose knowledge it holds). */
  owner: string
  instructions: string
  /** The note the chat is in (none — a chat of its own). */
  doc?: { title: string; path: string; text: string }
  links: PackLink[]
  /** The notes and files beside it. */
  folder: string[]
  messages: PackMessage[]
  /** The message to answer (its index). */
  question: number
  /** The size the pack keeps to, characters. */
  budget: number
  /** The agent can call tools (else it answers from the pack alone). */
  tools: boolean
  /** The app's components, a line each (what it may put in a note). */
  components?: string
  /** The document's AI memory (with a document only), and whether the agent may change it. */
  memory?: { memory?: DocMemory; writable: boolean }
  /** A harness turn: its rules, protocol and where the work stands (after the owner's instructions). */
  harness?: string
  /** Where the chat is: a document's discussion (none) or the app's chat (the agent panel). */
  surface?: 'doc' | 'app'
  /** Where the person is in the app (`appContextText`). */
  app?: string
  /** What the agent can do in each section, a line each. */
  sections?: string
  /** The catalog of how-tos (title and what for), read in full on demand. */
  guides?: string
  /** The older discussion summed up (`compact`): the messages given are those after it. */
  summary?: string
}
export interface Pack {
  system: string
  prompt: string
  /** How many earlier messages were left out (the size). */
  omitted: number
}

/** At most this share of the budget for the discussion (the rest — the note, its links). */
export const TALK_SHARE = 0.5
const MESSAGE_MAX = 4000

/** The note's text as the agent reads it: the shared mark off, the chat blocks — a word (the discussion is given apart). */
/** A private block whole (its fence and contents). */
const PRIVATE_FENCE = new RegExp(`^(\`\`\`|~~~)\\s*(${PRIVATE_BLOCKS.join('|')})\\b[^\\n]*\\n[\\s\\S]*?^\\1\\s*$`, 'gm')
export function noteForAgent(text: string): string {
  return text
    .replace(/^<!-- qa:shared doc=[0-9a-f-]{36} -->\n?/i, '')
    .replace(PRIVATE_FENCE, '[чат]')
    .trim()
}
/** A long text cut to a size: its headings (an outline) and its start; the rest — by a tool. */
function cutText(text: string, max: number, tools: boolean): string {
  if (text.length <= max) return text
  const outline = text
    .split('\n')
    .filter((l) => /^#{1,6}\s/.test(l))
    .join('\n')
  const head = text.slice(0, Math.max(0, max - outline.length - 200))
  return `${head}\n…\n[Документ длиннее — показано начало${tools ? '; целиком — инструмент doc_read' : ''}]\n\nОглавление:\n${outline}`
}
const line = (m: PackMessage) => `${m.name}: ${m.text.length > MESSAGE_MAX ? `${m.text.slice(0, MESSAGE_MAX)}…` : m.text}${m.attach ? `\n  ${m.attach}` : ''}`

/** Who the agent is in a document's discussion. */
const docRole = (p: PackInput): string[] => [
  `Ты — «${p.agentName}», ИИ-помощник ${p.owner}. Ты участвуешь в обсуждении в документе вместе с людьми и другими ИИ.`,
  'Обсуждение — это ход рассуждения по вопросу: учитывай его как контекст. Ответь на отмеченное сообщение по существу, на языке обсуждения.',
]
/** Who the agent is in the app's chat: the app's assistant, wherever the person is, going where the work is. */
const appRole = (p: PackInput): string[] => [
  `Ты — «${p.agentName}», ассистент приложения Qvarch у ${p.owner}: выполняешь его поручения в любом разделе приложения, сам переходишь туда, где работа (app_open), и действуешь инструментами раздела.`,
  'Разговор идёт в отдельном чате, вне документов. Ответь на отмеченное сообщение по существу: сделай работу, а в ответе дай итог и ссылки на то, что сделал.',
  p.app ?? '',
  p.sections ? `Разделы (инструменты раздела подключает tools_load):\n${p.sections}` : '',
  p.guides ? `Инструкции к типовым задачам (читай нужную перед работой — harness_guides_read):\n${p.guides}` : '',
  'Где искать знания: kb_search даёт ссылки на места в заметках, kb_read читает место по ссылке, kb_related — связанные заметки. Не читай всё подряд — только нужное.',
].filter(Boolean)

export function buildPack(p: PackInput): Pack {
  const system = [
    ...(p.surface === 'app' ? appRole(p) : docRole(p)),
    p.tools
      ? [
          'Ты работаешь внутри приложения Qvarch и свободно пользуешься его инструментами: дочитывай документ и ссылки (doc_read, link_read), ищи в базе знаний (kb_search → kb_read по ссылке, kb_related — связанное), смотри задачи Jira (jira_issue) и работу (work_today, work_period).',
          'Длинный результат пиши в документ (doc_section — свой раздел, doc_edit — точечно, «прилинкуй / добавь в документ» — тоже сюда; в отдельную заметку — только если просят), а в ответе дай итог и ссылку на место: [[Документ#Раздел]].',
          'Работа — в текущем документе. Заметки по ссылкам — контекст: читай и выполняй их (note_run меняет только результаты, не текст), но не правь. Нужны их значения — блок ```values name=<имя> с from: [[Заметка]] в текущем документе (выполнит её и даст {{ имя.значение }}). Пример оттуда надо подстроить под задачу — скопируй его блоки в текущий документ и меняй копию. Чужую заметку меняй, только если задача об этом или без этого нельзя, и скажи в ответе, что и зачем изменил. Новые заметки — только для результата, который просили; черновики и проверки догадок — в разделе текущего документа, лишнее потом убери.',
          'Документ — заметка Markdown с компонентами приложения. Где компонент подходит, вставляй его, а не самодельную замену: например, итоги и аналитика работы за период — компонент work. Как писать каждый — note_components.',
          'Автотесты Playwright: как писать и готовые проверки (сохранение, перезагрузка, дубли, вёрстка, нагрузка, матрица полей, перебор запроса, смена контекста) — qvarch_guide, навешивать — pw_check. Перебор значений в поле (матрица ввода) — готовая проверка pw_check kind=matrix, её значения — pw_check_values; перебор параметров запроса — kind=fuzz и тоже pw_check_values. Свой массив вариантов с циклом вместо них не пиши. Основа теста — сценарий, который пользователь записал сам: его локаторы не меняй без нужды. Не знаешь селекторов (пишешь шаги с нуля, локатор не находится) — сам посмотри страницу (page_look: адрес из компонента «Браузер» в документе или из теста) и бери локаторы оттуда, не выдумывай.',
          'Базы данных: блок ```sql db=<имя> — имя подключения бери только из db_connections (не выдумывай и не создавай), поля таблицы — из db_schema (тот же источник, что ER-диаграмма), перечисляй поля явно вместо select *, проверь запрос db_query, а вставив блок — выполни его (note_run).',
          'Серверы и команды: блок оболочки (```powershell / ```bash run, по SSH — ssh=<id> из ssh_sessions). На сервере без явного разрешения пользователя в этом разговоре — только чтение и проверки; любое изменение — сначала спроси. Как писать — qvarch_guide.',
          p.components ? `Компоненты:\n${p.components}` : '',
          `Ссылки пиши так, чтобы приложение их открывало:\n${Object.values(LINK_GUIDE)
            .map((s) => `- ${s}`)
            .join('\n')}`,
        ]
          .filter(Boolean)
          .join('\n')
      : 'Инструментов нет: отвечай по тому, что дано.',
    'Ответ — текст сообщения в чат, без вступлений. Не выдавай секреты (токены, пароли, cookie).',
    '‹скрыто› — значение, скрытое владельцем (hide в блоке): пользуйся им через {{ }} в блоках, но не пытайся узнать или вывести его и не снимай hide.',
    p.doc && p.memory ? `\n${memoryForAgent(p.memory.memory, p.tools && p.memory.writable)}` : '',
    p.instructions ? `\nУказания владельца:\n${p.instructions}` : '',
    p.harness ? `\n${p.harness}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  // the discussion: the question and as many messages before it as fit (the latest kept first)
  const talkMax = Math.floor(p.budget * TALK_SHARE)
  const before = p.messages.slice(0, p.question)
  const asked = p.messages[p.question]
  const kept: string[] = []
  let size = (asked ? line(asked).length : 0) + (p.summary?.length ?? 0)
  for (let i = before.length - 1; i >= 0; i--) {
    const l = line(before[i])
    if (size + l.length > talkMax) break
    kept.unshift(l)
    size += l.length
  }
  const omitted = before.length - kept.length
  const talk = [
    ...(p.summary ? [`Сводка обсуждения ранее:\n${p.summary}\n— дальше сообщения после неё —`] : []),
    ...(omitted ? [`[…ещё ${omitted} сообщений раньше${p.tools ? ' — инструмент chat_history' : ''}]`] : []),
    ...kept,
    ...(asked ? [`→ ${line(asked)}   ← ответь на это`] : []),
  ].join('\n')

  const links = p.links.length ? `Ссылки в документе:\n${p.links.map((l) => `- ${l.raw} → ${l.says}`).join('\n')}` : ''
  const folder = p.folder.length ? `Рядом в папке: ${p.folder.join(', ')}` : ''
  const fixed = [links, folder, `Обсуждение:\n${talk}`].filter(Boolean).join('\n\n')
  const docMax = Math.max(2000, p.budget - fixed.length - system.length)
  const doc = p.doc ? `Документ «${p.doc.title}» (${p.doc.path}):\n${cutText(noteForAgent(p.doc.text), docMax, p.tools) || '(пусто)'}` : 'Чат без документа.'
  return { system, prompt: `${doc}\n\n${fixed}`, omitted }
}
