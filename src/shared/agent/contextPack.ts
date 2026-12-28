import type { DocMemory } from './docAi'
import { isUntitledName } from '../vault'
import type { ToolArea } from './toolPolicy'
import type { PlaceRules } from './placeRules'
import type { ToolAccessMode } from './spec/rules'
import type { HarnessTold } from './harness/model'
import { rulesFor, rulesText, type AreaData, type SpecState } from './spec/compile'
import { partsOf } from './spec/contextParts'
import type { ContextPart } from './spec/part'
import { parts, tag } from './spec/text'
import { hasChatDocs } from './parts/chatDocs'
import { talkOf } from './parts/discussion'

/**
 * What an agent is given for a turn, in tagged parts — each part a module (`parts/*.ts`: its tag, how it is made, its
 * rules), found by the build. The system part: who it is, the rules this turn holds (chosen by its state), then the
 * system parts in their order (the steady first: it is cached). The message: the message parts in their order, the one
 * that fills (the document) given the size the others leave. Built anew each turn, within a size the model takes.
 */

/** A message of the discussion as the agent reads it. */
export interface PackMessage {
  name: string
  text: string
  /** Its attachment in a line («📎 SQL «rows», 120 строк»). */
  attach?: string
  /** Its place in the room (the summary of the history says up to which it folded). */
  seq?: number
  /** The reactions put on it, in a line («👍 Анна; ❤ Борис»). */
  reactions?: string
  /** Not words but a reaction put on the message before it — an answer to it. */
  reaction?: { emoji: string }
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
  /** How the model has the app's tools (none — it answers from the pack alone). */
  access: ToolAccessMode
  /** The document's AI memory (with a document only), and whether the agent may change it. */
  memory?: { memory?: DocMemory; writable: boolean }
  /** A harness turn: its mode (its rules follow it) and the work's data (after the owner's instructions). */
  harness?: HarnessTold
  /** Where the chat is: a document's discussion (none) or the app's chat (the agent panel). */
  surface?: 'doc' | 'app'
  /** Where the person is in the app (`appContextText`). */
  app?: string
  /** The catalog of how-tos (title and what for), read in full on demand. */
  guides?: string
  /** The older discussion summed up (`compact`): the messages given are those after it. */
  summary?: string
  /** Folders of the owner's computer given to the chat (read with fs_*; Claude Code works there). */
  places?: readonly string[]
  /** The projects' rules for AI agents found in those folders (AGENTS.md…; what its AI reads by itself — left out). */
  placeRules?: PlaceRules
  /** The areas whose rules hold (`ruleAreas`). */
  areas?: readonly ToolArea[]
  /** The data their rules speak of (the notebook's components), from the app's registries. */
  areaData?: AreaData
}

export interface Pack {
  system: string
  prompt: string
  /** How many earlier messages were left out (the size). */
  omitted: number
}

/** At most this share of the budget for the discussion (the rest — the note, its links). */
export const TALK_SHARE = 0.5

/** Who the agent is: in a document's discussion, or the app's assistant in a chat of its own. */
const roleOf = (p: PackInput): string =>
  p.surface === 'app'
    ? `Ты — «${p.agentName}», ассистент приложения Qvarch; владелец — ${p.owner}. Выполняешь его поручения в любом разделе приложения; разговор — в отдельном чате, вне документов.`
    : `Ты — «${p.agentName}», ИИ-помощник; владелец — ${p.owner}. Участвуешь в обсуждении документа вместе с людьми и другими ИИ.`

/** The turn's state, from what it is given (the rules and the parts follow it). */
function stateOf(p: PackInput): SpecState {
  const tools = p.access !== 'none'
  const app = p.surface === 'app'
  const memory = p.doc && p.memory ? (tools && p.memory.writable ? 'write' : 'read') : undefined
  return {
    surface: app ? 'app' : 'doc',
    access: p.access,
    areas: p.areas ?? [],
    doc: !!p.doc,
    ...(p.doc && isUntitledName(p.doc.title) ? { untitledDoc: true } : {}),
    ...(p.messages[p.question]?.reaction ? { reaction: true } : {}),
    ...(p.messages.length > p.question + 1 ? { later: true } : {}),
    places: !!p.places?.length,
    projectRules: !!p.placeRules && (!!p.placeRules.files.length || !!p.placeRules.dirs.length),
    ...(memory ? { memory } : {}),
    guides: app && !!p.guides,
    chatDocs: hasChatDocs(p.chatDocs),
    ...(p.harness ? { harness: p.harness.mode, workRules: p.harness.workRules } : {}),
  }
}

/** A side's parts said in their order: the ones that fill — last, given the size the rest left. */
function sideText(list: readonly ContextPart[], p: PackInput, s: SpecState, room: number): string {
  const fixed = new Map(list.filter((x) => !x.fills).map((x) => [x, x.say({ p, s, rest: 0 })]))
  const rest = room - [...fixed.values()].join('\n\n').length
  return parts(...list.map((x) => fixed.get(x) ?? x.say({ p, s, rest })))
}

export function buildPack(p: PackInput): Pack {
  const s = stateOf(p)
  const system = parts(tag('role', roleOf(p)), rulesText(rulesFor(s, p.areaData?.rules)), sideText(partsOf('system'), p, s, Infinity))
  const prompt = sideText(partsOf('prompt'), p, s, p.budget - system.length)
  return { system, prompt, omitted: talkOf(p).omitted }
}
