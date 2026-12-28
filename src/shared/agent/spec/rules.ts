import type { ToolArea } from '../toolPolicy'
import type { TurnMode } from '../harness/model'

/**
 * A rule an agent is given: an id, when it holds, what to do — an order, short, one line; the places it is about (a
 * tool, a `<part>` of the context) named by their names. Each rule lives with what it is about: a part of the context
 * — in that part's module (`parts/*.ts`), an area's tools — in their module (`main/tools/*Tools.ts`). Here — only the
 * turn's own protocol: how to answer, how to come to the tools. Which rules a turn gets is decided by `rulesFor` from
 * the turn's state alone.
 */

/** How the model has the app's tools: found and loaded by it (our loop), all at once (Claude Code), none (a harness elsewhere). */
export const TOOL_ACCESS = ['lazy', 'all', 'none'] as const
export type ToolAccessMode = (typeof TOOL_ACCESS)[number]
/** The modes with tools. */
export const WITH_TOOLS: readonly ToolAccessMode[] = ['lazy', 'all']

export type SpecSurface = 'doc' | 'app'

/** When a rule holds: each field given must fit the turn (none given — always). */
export interface When {
  surface?: SpecSurface
  access?: readonly ToolAccessMode[]
  /** One of these areas at hand. */
  area?: readonly ToolArea[]
  doc?: boolean
  /** The chat's document still has the name it was made with («Без названия»). */
  untitledDoc?: boolean
  /** The question is a reaction put on the agent's message (an answer to it). */
  reaction?: boolean
  /** Something was written in the chat after the question (it waited its turn). */
  later?: boolean
  /** The chat has folders of the computer. */
  places?: boolean
  /** Rules of a project were found in them. */
  projectRules?: boolean
  /** The document's memory: kept by the agent, or only read. */
  memory?: 'write' | 'read'
  /** The how-tos are listed. */
  guides?: boolean
  /** The chat has documents besides its own. */
  chatDocs?: boolean
  /** A harness turn of one of these modes (false — not a harness turn). */
  harness?: false | readonly TurnMode[]
  /** The harness's note has rules of its work. */
  workRules?: boolean
}

export interface Rule {
  id: string
  when: When
  text: string
}

const T = WITH_TOOLS

/** The turn's own protocol: the answer, the tools. */
export const TURN_RULES: readonly Rule[] = [
  // ---------- the answer ----------
  { id: 'answer.form', when: {}, text: 'Ответ — текст сообщения в чат, без вступлений.' },
  { id: 'answer.facts', when: {}, text: 'Утверждай только проверенное (прочитано, запущено, найдено); вывод без проверки называй предположением; чего не нашёл — так и скажи.' },
  { id: 'answer.secrets', when: {}, text: 'Не выдавай секреты: токены, пароли, cookie.' },
  { id: 'answer.priority', when: {}, text: 'Указания расходятся — сильнее слова пользователя в чате, затем указания владельца, затем правила проекта, затем эти правила; answer.secrets и answer.hidden не отменяет никто.' },
  { id: 'answer.hidden', when: {}, text: '‹скрыто› — значение, скрытое владельцем (hide в блоке): пользуйся им через {{ }} в блоках; не пытайся узнать или вывести его, не снимай hide.' },
  // ---------- the tools ----------
  { id: 'tools.none', when: { access: ['none'] }, text: 'Инструментов приложения у тебя нет: отвечай по тому, что дано.' },
  { id: 'tools.lazy', when: { access: ['lazy'] }, text: 'Инструменты приложения подключай по задаче: tools_find (слова задачи → имена) → tools_load (нужные) → вызов со следующего шага; под разговор без дела не подключай.' },
  { id: 'tools.listed', when: { access: T }, text: 'Вызывай только инструменты из своего списка: имя, встреченное в тексте, — ещё не инструмент.' },
  { id: 'tools.links', when: { access: T }, text: 'Ссылку из сообщения или документа открывай link_read.' },
]

/**
 * What a client of the MCP server from outside the app (no turn of ours: no discussion, no document) is told besides
 * the rules of its tools' areas.
 */
export const OUTSIDE_RULES: readonly string[] = ['answer.facts', 'answer.secrets', 'answer.hidden', 'tools.links', 'links.format']
