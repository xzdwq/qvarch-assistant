import { LINK_GUIDE } from '../notebook/links'
import { PRIVATE_BLOCKS } from '../notebook/kbChunks'
import { memoryForAgent, type DocMemory } from './docAi'
import { areaRulesFor } from './areaRules'
import type { ToolArea } from './toolPolicy'
import { placeRulesText, type PlaceRules } from './placeRules'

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
/** A chat's documents besides the one in the pack: its other notes, its folders with their notes (paths, no `.md`). */
export interface ChatDocsSaid {
  docs: string[]
  folders: Array<{ path: string; notes: string[] }>
}

/** The chat's documents in a line or two (none given — nothing). */
export function chatDocsText(c: ChatDocsSaid | undefined): string {
  if (!c || (!c.docs.length && !c.folders.length)) return ''
  const docs = c.docs.length ? [`Ещё документы чата: ${c.docs.join(', ')}`] : []
  const folders = c.folders.map((f) => `Папка чата «${f.path}»: ${f.notes.length ? f.notes.join(', ') : 'заметок нет'}`)
  return [...docs, ...folders, 'Читай их note_read по пути, когда нужны.'].join('\n')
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
  /** The chat's other documents in the notebook (a panel chat may be given several notes and folders). */
  chatDocs?: ChatDocsSaid
  messages: PackMessage[]
  /** The message to answer (its index). */
  question: number
  /** The size the pack keeps to, characters. */
  budget: number
  /** The agent can call tools (else it answers from the pack alone). */
  tools: boolean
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
  /** Folders of the owner's computer given to the chat (read with fs_*; Claude Code works there). */
  places?: readonly string[]
  /** The projects' rules for AI agents found in those folders (AGENTS.md…; what its AI reads by itself — left out). */
  placeRules?: PlaceRules
  /** The areas at hand (the person's section, the notebook with a document): their rules are said, the rest — not. */
  areas?: readonly ToolArea[]
}

/** What the agent is told of the chat's folders of the computer. */
export const placesText = (places: readonly string[], tools: boolean): string =>
  places.length
    ? `Папки компьютера, открытые этому чату${tools ? ' (только чтение: fs_list — содержимое, fs_find — поиск по имени, fs_read — файл по частям)' : ''}:\n${places.map((p) => `- ${p}`).join('\n')}\nВне них файлы компьютера недоступны. Ссылаясь на файл, пиши его путь целиком.`
    : ''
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
  p.sections ? `Разделы приложения:\n${p.sections}` : '',
  p.guides ? `Инструкции к типовым задачам (читай нужную перед работой — harness_guides_read):\n${p.guides}` : '',
].filter(Boolean)

export function buildPack(p: PackInput): Pack {
  const system = [
    ...(p.surface === 'app' ? appRole(p) : docRole(p)),
    placesText(p.places ?? [], p.tools),
    p.placeRules ? placeRulesText(p.placeRules, p.tools) : '',
    p.tools
      ? [
          'Инструменты приложения — по задаче, когда о ней просят: tools_find (слова задачи → имена и строка описания) → tools_load (нужные: описание, параметры, правила) → вызов. Под разговор без дела не подключай. Ссылки из сообщений — link_read.',
          'Блокнот — документация проектов и работы: у чата бывает документ — итоги и описание пиши туда.',
          // (a panel chat's document is given by its agent too: a chat in a note has that note)
          p.surface === 'app' ? 'Нет документа, а работа останется (тест Playwright, описание, отчёт) — создай заметку в Блокноте (note_create, в папке проекта) и сразу привяжи её к чату: chat_doc — с этого момента она документ чата: пиши в неё doc_section / doc_edit и запиши в её память (doc_memory) цель и договорённости.' : '',
          ...areaRulesFor(p.areas ?? []),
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
  const fixed = [links, folder, chatDocsText(p.chatDocs), `Обсуждение:\n${talk}`].filter(Boolean).join('\n\n')
  const docMax = Math.max(2000, p.budget - fixed.length - system.length)
  const doc = p.doc ? `Документ «${p.doc.title}» (${p.doc.path}):\n${cutText(noteForAgent(p.doc.text), docMax, p.tools) || '(пусто)'}` : 'Чат без документа.'
  return { system, prompt: `${doc}\n\n${fixed}`, omitted }
}
