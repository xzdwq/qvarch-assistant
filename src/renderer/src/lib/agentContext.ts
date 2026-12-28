import { attachForAgent } from '@shared/agent/attachLine'
import type { AgentProfileView } from '@shared/agent/profiles'
import { turnScope, type TurnRequest, type TurnSurface } from '@shared/agent/turn'
import { shows } from '@shared/agent/appContext'
import { notesInFolder, type ChatBound } from '@shared/agent/chatDocTabs'
import type { ChatDocsSaid, PackMessage } from '@shared/agent/contextPack'
import { openNotePath, snapshotNow } from './agent/appContextSources'
import { placesOf, places } from './agent/places'
import { thinkIn } from './agent/workFeed'
import { boundOf } from './agent/roomDocs'
import { markRoomSection } from './agent/roomSections'
import { turnPlaces } from '@shared/agent/places'
import type { Caller } from '@shared/agent/trigger'
import { durText, parseNoteLink, periodText } from '@shared/noteEvents'
import { linksIn, parseChatLink, type LinkKind, type NoteLinkRef } from '@shared/notebook/links'
import { authorName, isChatFile, reactionsLine, type ChatAttach, type ChatFile, type ChatMessage, type ChatRoom } from '@shared/transport/chat'
import { voiceTextOf } from './voiceText'
import type { RefCard } from '@shared/transport/refCards'
import { resolveWiki } from '@shared/vault'
import { docPaths } from '@nb/workspace/sharedDocs'
import { docAiFor } from '@nb/workspace/docAiStore'
import { sharedDocOf } from '@shared/transport/space'
import { refCardOf } from '@nb/workspace/sharedRefs'
import { dirOf, docs, files, loadTree, noteName } from './notebook'
import { roomOf, showRoom, talkOf } from './chat'
import { eventOf, eventsNow, issueOf } from './noteEvents'
import { useTransport } from './transport'
import { agentIdOfProfile } from './agents'

/**
 * What an agent's turn is told, gathered here (the window has the chat, the notes, the tasks and events): the note the
 * chat is in, each of its links said in a line (and what `link_read` gives of a task or an event), the notes beside it,
 * the discussion with the question.
 */

/** The note a chat lives in: its block's note (open, else found on the disk), a comment's shared note. */
export async function noteOfRoom(room: ChatRoom): Promise<string | undefined> {
  if (room.doc) return docPaths.get(room.doc)
  const mark = `room: ${room.id}`
  for (const [p, d] of docs) if (d.loaded && d.text.includes(mark)) return p
  return (await window.qa.vaultNotesWith(mark))[0]
}
async function textOf(path: string): Promise<string> {
  const d = docs.get(path)
  return d?.loaded ? d.text : window.qa.vaultRead(path)
}

type Said = { says: string; full?: string }
const jiraSays = (key: string, card?: RefCard): Said => {
  const i = issueOf(key) ?? (card?.kind === 'jira' ? card.issue : undefined)
  if (!i) return { says: `задача ${key} (нет данных)` }
  const head = `задача «${i.key} ${i.summary}», статус «${i.status}»${i.assignee ? `, исполнитель ${i.assignee}` : ''}`
  return { says: head, full: `${head}\nТип: ${i.type}${i.priority ? `, приоритет ${i.priority}` : ''}${i.due ? `, срок ${i.due}` : ''}\n\n${i.description ?? '(без описания)'}` }
}
const eventSays = (url: string, card?: RefCard): Said => {
  const l = parseNoteLink(url)
  const own = l?.kind === 'event' ? eventOf(l.day, l.id) : undefined
  const e = own ?? (card?.kind === 'event' ? card.event : undefined)
  if (!e) return { says: 'событие (нет данных)' }
  const now = Date.now()
  const head = `событие «${e.label}», ${periodText(e, now)} (${durText(e.end - e.start)})`
  const desc = card?.kind === 'event' && !own ? card.event.description : undefined
  return { says: head, full: `${head}${desc ? `\n\n${desc}` : ''}` }
}
/** Each kind of link — how it is said (the compiler checks none is missing). */
const SAYS: Record<LinkKind, (l: NoteLinkRef, note: string | undefined) => Said> = {
  note: (l) => {
    const path = resolveWiki(l.target, files.value)
    const part = l.kind === 'note' && l.section ? `, раздел «${l.section}»` : ''
    return { says: path ? `заметка «${path}»${part}` : 'заметки нет' }
  },
  file: (l) => ({ says: `файл ${l.target}` }),
  jira: (l, note) => {
    const link = parseNoteLink(l.target)
    return jiraSays(link?.kind === 'jira' ? link.key : l.target, note ? refCardOf(note, l.target) : undefined)
  },
  event: (l, note) => eventSays(l.target, note ? refCardOf(note, l.target) : undefined),
  doc: (l) => {
    const path = docPaths.get(l.target.split('/').pop() ?? '')
    return { says: path ? `общая заметка «${path}»` : 'общая заметка (нет доступа)' }
  },
  web: (l) => ({ says: `внешняя ссылка ${l.target}` }),
  chat: (l) => {
    const id = parseChatLink(l.target)
    const r = id ? roomOf(id) : undefined
    return { says: r ? `чат «${r.title}» (link_read — его сообщения)` : 'чат (нет доступа)' }
  },
}

const FOLDER_MAX = 40
/** The voice messages heard for a turn: the question's and those less than this many messages from it, before or after. */
const VOICE_HEARD = 6
const isVoice = (a: ChatAttach) => a.kind === 'voice' && isChatFile(a.data)
/** A voice message as the agent reads it: its words (recognized here), or why there are none. */
async function voiceLine(room: string, a: ChatAttach): Promise<string> {
  try {
    const words = await voiceTextOf(room, a.data as ChatFile)
    return words ? `🎤 голосовое (${a.title}), расшифровка: «${words}»` : `🎤 голосовое (${a.title}) — слов не распознано`
  } catch (e) {
    return `🎤 голосовое (${a.title}) — не расшифровано: ${e instanceof Error ? e.message : String(e)}`
  }
}

const placesField = (list: string[]) => (list.length ? { places: list } : {})
const noMd = (p: string) => p.replace(/\.md$/i, '')
/** A panel chat's documents besides the one in the pack (`path`): its other notes, its folders with their notes. */
function chatDocsSaid(bound: ChatBound, path: string | undefined): ChatDocsSaid {
  return {
    docs: bound.docs.filter((d) => d !== path).map(noMd),
    folders: bound.folders.map((f) => ({ path: f, notes: notesInFolder(f, files.value).slice(0, FOLDER_MAX).map(noMd) })),
  }
}
/**
 * `reaction` — the turn answers a reaction (this emoji, put by the person it answered) on its agent's message —
 * `message` — instead of words.
 */
export async function turnRequestFor(o: { turn: string; room: ChatRoom; message: ChatMessage; profile: AgentProfileView; caller: Caller; reaction?: { emoji: string; by: string } }): Promise<TurnRequest> {
  if (!files.value.length) await loadTree()
  await showRoom(o.room.id).catch(() => undefined)
  const home = await noteOfRoom(o.room)
  // a chat in no note is the app's chat (the agent panel): its document — the one given to it, else the note open
  // while the owner is in the notebook (elsewhere a note open there is not what the talk is about); it is told where
  // the owner is — never for someone else's call
  const surface: TurnSurface = home ? 'doc' : 'app'
  // (a panel chat made before its section was kept: the section of its owner's first message)
  if (!home && o.caller === 'owner') markRoomSection(o.room.id)
  const scope = turnScope(o.caller, surface)
  // (what else the chat is given — its other notes, its folders — goes with it, the home note's chat too)
  const bound = scope.focusNote || home ? boundOf(o.room.id) : undefined
  const path = home ?? bound?.docs[0] ?? (scope.focusNote && shows(snapshotNow(), 'notebook') ? openNotePath() : undefined)
  const said = bound ? chatDocsSaid(bound, path) : undefined
  const chatDocs = said && (said.docs.length || said.folders.length) ? said : undefined
  const text = path ? await textOf(path).catch(() => undefined) : undefined
  // (with the ones written with no server: they wait to go, the agent reads them)
  const loaded = talkOf(o.room.id)
  const list = loaded.some((m) => m.id === o.message.id) ? loaded : [...loaded, o.message]
  const question = list.findIndex((m) => m.id === o.message.id)
  const linked = linksIn(`${text ?? ''}\n${o.message.text}`)
  if (linked.some((l) => l.kind === 'event')) await eventsNow()
  const links = linked.map((l) => ({ raw: l.raw, ...SAYS[l.kind](l, path) }))
  // the document's memory: changed by one's own call, or in a shared note (where anyone's agent works for all)
  const memory = path && text !== undefined ? await docAiFor(path).then((ai) => ai.memory, () => undefined) : undefined
  const folder = path ? files.value.filter((p) => p !== path && dirOf(p) === dirOf(path)).slice(0, FOLDER_MAX).map(noteName) : []
  const talk: PackMessage[] = await Promise.all(
    list.map(async (m, i) => {
      // (the voice messages near the question are heard: their words given — the agent reads no sound)
      const attach = m.attach && isVoice(m.attach) && Math.abs(i - question) < VOICE_HEARD ? await voiceLine(m.room, m.attach) : m.attach && attachForAgent(m.attach)
      const reactions = reactionsLine(m)
      return { name: authorName(m), text: m.text, seq: m.seq, ...(attach ? { attach } : {}), ...(reactions ? { reactions } : {}) }
    }),
  )
  // (a reaction put on the agent's message instead of words: the answer — after the message it is put on)
  const owner = useTransport().value.name || 'владелец'
  const messages = o.reaction ? [...talk.slice(0, question + 1), { name: o.reaction.by, text: '', reaction: { emoji: o.reaction.emoji } }] : talk
  const asked = o.reaction ? messages.length - 1 : question
  return {
    turn: o.turn,
    profile: o.profile.id,
    agent: agentIdOfProfile(o.profile),
    agentName: o.room.agents?.find((a) => a.id === agentIdOfProfile(o.profile))?.name ?? o.profile.name,
    caller: o.caller,
    room: o.room.id,
    owner,
    ...(path && text !== undefined ? { doc: { title: noteName(path), path, text }, memory: { ...(memory ? { memory } : {}), writable: o.caller === 'owner' || !!sharedDocOf(text) } } : {}),
    links,
    folder,
    ...(chatDocs ? { chatDocs } : {}),
    messages,
    question: asked,
    surface,
    think: thinkIn(o.room.id, o.profile.think),
    ...(scope.app ? { app: snapshotNow() } : {}),
    // (the chat's folders of the computer and the pinned ones the message names: read by the owner's calls only — main checks it again)
    ...(o.caller === 'owner' ? placesField(turnPlaces(placesOf(o.room.id), places.value, o.message.text)) : {}),
  }
}
