import { computed, ref, shallowRef, watch } from 'vue'
import { CHAT_PAGE, cleanChatText, mentionable, mentionsIn, mergeMessages, roomWithMessage, sortRooms, type ChatAgent, type ChatMessage, type ChatReply, type ChatRoom, type Outgoing } from '@shared/transport/chat'
import { DEFAULT_CHAT, type ChatPrefs } from '@shared/transport/constants'
import { remoteError } from '@shared/remoteError'
import { CHAT_FEED_MARK } from '@nb/blocks/chat/model'
import { openNote } from './mentions'
import { onServerEvents, type ServerEventHandlers } from './serverEvents'
import { historyOf, roomOfLocal, writtenSince, type LocalChat, type LocalPost } from '@shared/transport/localChat'
import { changeLocal, dropLocal, isLocal, loadLocals, localChat, localChats, makeLocal, postToLocal } from './localChatRooms'
import { countReaction } from './quickReactions'
import { reactionsPut } from '@shared/agent/trigger'
import { isUnanswered, type DeviceInfo } from '@shared/transport/protocol'
import { serverCall, serverOnline, useTransport } from './transport'
import { answeredWaiting, nextWaitingSeq, replySeqFor, waitingKey, waitingMessage, type ChatCacheData } from '@shared/transport/chatOffline'
import { fetchSince } from '@shared/agent/missedCalls'
import { startChatCache } from './chatCache'
import { keepOutbox, readOutbox } from './chatOutbox'

export type { Outgoing }
/** «Печатает…» stays this long after the last sign. */
const TYPING_MS = 3000


/**
 * The chats of the main window, one state for every chat block (two blocks of one room show the same): the rooms,
 * each room's loaded messages (pages, newest last), messages on their way, «печатает…». No server — a new chat is kept
 * here (localChatRooms: one's own, with one's agents, its history on this computer) until a person is added — then it
 * is brought to the server whole. Online again — the rooms and the loaded messages fetched anew and the messages on
 * their way sent (the same ids: each kept once).
 */
const transport = useTransport()
export const chatOnline = serverOnline
export const chatMe = computed(() => transport.value.deviceId)
const meInfo = () => ({ id: chatMe.value, name: transport.value.name || 'Вы' })
export const chatRooms = shallowRef<ChatRoom[]>([])
const messages = shallowRef(new Map<string, ChatMessage[]>())
/** Rooms whose oldest message is loaded. */
const complete = ref(new Set<string>())
const outbox = shallowRef<Outgoing[]>(readOutbox())
const typing = shallowRef(new Map<string, { name: string; until: number }>())
/** «… печатает» shown in a room for a while; once it runs out the room's line goes (expired ones are dropped). */
function setTyping(room: string, name: string): void {
  typing.value = new Map(typing.value).set(room, { name, until: Date.now() + TYPING_MS })
  setTimeout(() => {
    const now = Date.now()
    typing.value = new Map([...typing.value].filter(([, t]) => t.until > now))
  }, TYPING_MS + 50)
}
/** The rooms shown now (a block on screen, the window in front): their messages are read as they come. */
const watched = new Map<string, number>()
export const chatPrefs = ref<ChatPrefs>(DEFAULT_CHAT)

export const roomOf = (id: string) => chatRooms.value.find((r) => r.id === id)
export const messagesOf = (id: string) => messages.value.get(id) ?? []
export const pendingOf = (id: string) => outbox.value.filter((o) => o.room === id)
/** The room's talk as the agents read it: its messages, then the ones written with no server (waiting to go). */
export const talkOf = (id: string): ChatMessage[] => [
  ...messagesOf(id),
  ...pendingOf(id)
    .filter((o) => o.pseq !== undefined)
    .map((o) => waitingMessage(o, meInfo())),
]
/** The messages kept from the last run, waiting to go, that one's agents answered then. */
export const answeredBefore = (): Outgoing[] => answeredWaiting(outbox.value)
export const isComplete = (id: string) => complete.value.has(id)
/** «Анна печатает…», «ИИ · Анна работает…» (none — '' ). */
export function typingIn(id: string): string {
  const t = typing.value.get(id)
  return t && t.until > Date.now() ? t.name : ''
}

const setMessages = (id: string, list: ChatMessage[]) => (messages.value = new Map(messages.value).set(id, list))
const setRoom = (r: ChatRoom) => (chatRooms.value = sortRooms([...chatRooms.value.filter((x) => x.id !== r.id), r]))
/** A room as the server answered it (made, renamed, someone added). */
export const upsertRoom = (r: ChatRoom) => setRoom(r)
/** A local chat shown: its room and all its messages. */
function showLocal(c: LocalChat): void {
  setRoom(roomOfLocal(c, meInfo()))
  setMessages(c.id, c.messages)
  complete.value = new Set(complete.value).add(c.id)
}
/** A local chat made whole elsewhere (a fork) shown. */
export const showKept = (c: LocalChat) => showLocal(c)
/** A chat of one's own kept here (made with no server; its block keeps its title): shown, made here when new. */
export function holdRoom(id: string, title: string): void {
  if (roomOf(id)) return
  void makeLocal(id, title).then((c) => {
    showLocal(c)
    // (messages written to it before it was kept here — they wait no more)
    for (const o of outbox.value) if (o.room === id) deliverInLine(o)
  })
}
/** The chat is kept on this computer only (not on the server: one's own, a person never added). */
export const isHeld = (id: string) => isLocal(id)
/**
 * A local chat brought to the server (a person is being added): its agents and its whole history (each message by
 * its own id — sent again, kept once), then it is the server's; the copy here taken away.
 */
export async function publishLocal(id: string): Promise<ChatRoom> {
  const c = localChat(id)
  if (!c) return roomOf(id)!
  const r = await serverCall('chat.create', { id, title: c.title, agents: c.agents.map((a) => ({ id: a.id, name: a.name })), history: historyOf(c) })
  // (written here while it was on its way: goes after it, as any message waiting to be sent)
  const late = writtenSince(c, localChat(id) ?? c)
  outbox.value = [...outbox.value, ...late]
  setMessages(id, c.messages)
  await dropLocal(id)
  setRoom(r)
  await loadLatest(id).finally(() => late.forEach(deliverInLine))
  return r
}
/** A local chat renamed. */
export async function renameLocal(id: string, title: string): Promise<void> {
  showLocal(await changeLocal(id, (c) => ({ ...c, title })))
}
/** One's agent put in a local chat / taken out of it. */
export async function setLocalAgents(id: string, fn: (agents: ChatAgent[]) => ChatAgent[]): Promise<void> {
  showLocal(await changeLocal(id, (c) => ({ ...c, agents: fn(c.agents) })))
}

/** Told of every message come into a room (here or from the server): the agents listen. */
const listeners = new Set<(m: ChatMessage) => void>()
export const onRoomMessage = (fn: (m: ChatMessage) => void) => void listeners.add(fn)
/**
 * A message posted into a room as one's agent's (or with an attachment): kept here for a local chat, sent to the
 * server for the others.
 */
export async function postMessage(room: string, p: LocalPost): Promise<ChatMessage> {
  if (isLocal(room)) {
    const m = await postToLocal(room, meInfo(), p)
    received(m)
    return m
  }
  const clientId = crypto.randomUUID()
  // no server: it waits in line (shown already; the agents read it), sent in order once the server is there; messages
  // of the room waiting still — it goes after them (an answer never before its question)
  if (!chatOnline.value || pendingOf(room).some((o) => o.pseq !== undefined)) return wait(room, clientId, p)
  try {
    const m = await serverCall('chat.send', {
      room,
      text: p.text,
      clientId,
      ...(p.agent ? { agent: p.agent.id } : {}),
      ...(p.chain ? { chain: p.chain } : {}),
      ...(p.mentions?.length ? { mentions: p.mentions } : {}),
      ...(p.attach ? { attach: p.attach } : {}),
      ...(p.reply ? { reply: replySeqFor(room, p.reply, sentSeqs) } : {}),
    })
    received(m)
    return m
  } catch (e) {
    // (the server may not have got it: an agent's answer is never lost — it waits too, by the same id: kept once; a
    // refusal is told to who sent it)
    if (mayNotHaveCome(e)) return wait(room, clientId, p)
    throw e
  }
}
/** Whether a request may not have come to the server (to be sent again), not been refused by it. */
const mayNotHaveCome = (e: unknown) => !chatOnline.value || isUnanswered(remoteError(e))
/** An agent's message the server refused kept in the room, with why: the person sends it again or takes it away (the room is no more — nothing). */
export function keepRefused(room: string, p: LocalPost, e: unknown): void {
  if (roomOf(room)) outbox.value = [...outbox.value, { ...p, room, clientId: crypto.randomUUID(), at: Date.now(), failed: remoteError(e), refused: true }]
}
/** A message written with no server put in line: numbered after the room's last one, the agents told of it. */
function wait(room: string, clientId: string, p: LocalPost): ChatMessage {
  // (its answer lost, the message itself came: nothing to wait for)
  const came = messagesOf(room).find((m) => m.clientId === clientId)
  if (came) return came
  const r = roomOf(room)
  const o: Outgoing = { ...p, room, clientId, at: Date.now(), pseq: nextWaitingSeq(r ?? { lastSeq: 0 }, pendingOf(room)) }
  outbox.value = [...outbox.value, o]
  const m = waitingMessage(o, meInfo())
  for (const fn of listeners) fn(m)
  if (chatOnline.value) deliverInLine(o)
  return m
}
/** The waiting messages sent this run, by room: the number each waited under → the server's (an answer to one goes with it). */
const sentSeqs = new Map<string, number>()
/** One's agent working in a room: told to the room (a local one, or no server — shown here). */
export function tellAgentWorking(room: string, agent: { id: string; name: string }): void {
  if (!isLocal(room) && chatOnline.value) return void serverCall('chat.typing', { room, agent: agent.id }).catch(() => undefined)
  setTyping(room, `${agent.name} работает…`)
}
/**
 * A chat taken away from this person: one kept here — gone; the server's — left (the others keep it; nobody left —
 * gone whole). Its messages, its messages on their way forgotten here.
 */
export async function deleteChat(id: string): Promise<void> {
  if (isLocal(id)) await dropLocal(id)
  else await serverCall('chat.leave', { room: id })
  chatRooms.value = chatRooms.value.filter((r) => r.id !== id)
  const m = new Map(messages.value)
  m.delete(id)
  messages.value = m
  outbox.value = outbox.value.filter((o) => o.room !== id)
}
/** The branches of a main conversation (its people's other chats). */
export const branchesOf = (main: string) => chatRooms.value.filter((r) => r.parent === main)

/** The room the feeds show (a notification's click picks it). */
export const feedRoom = ref('')
/**
 * A chat opened (a notification's click): the note with its block, else a note with a feed of the chats (it picked
 * there); neither — said why (its note deleted: it may be put in a note again by «@чат», or deleted).
 */
export async function openChat(room: string): Promise<void> {
  feedRoom.value = room
  const own = await window.qa.vaultNotesWith(`room: ${room}`)
  const path = own[0] ?? (await window.qa.vaultNotesWith(CHAT_FEED_MARK))[0]
  if (!path) throw new Error('Этого чата нет ни в одной заметке (документ удалён) — вставьте его в заметку через «@чат» или удалите')
  await openNote(path)
}

/** The rooms as the server has them, and the chats still held here. */
async function loadRooms(): Promise<void> {
  const rooms = await serverCall('chat.rooms', {})
  chatRooms.value = sortRooms([...rooms, ...chatRooms.value.filter((r) => isHeld(r.id) && !rooms.some((x) => x.id === r.id))])
  serverRooms = true
}
/** The rooms came from the server this run (the kept copy is shown only before). */
let serverRooms = false
/** The server's chats as last seen, shown with no server (the ones here already stay as they are). */
function showCached(c: ChatCacheData): void {
  chatRooms.value = sortRooms([...chatRooms.value, ...c.rooms.filter((r) => !roomOf(r.id))])
  const m = new Map(messages.value)
  for (const [id, list] of Object.entries(c.messages)) if (!m.has(id)) m.set(id, list)
  messages.value = m
}
/** The local chats shown (from the start, with or without a server). */
async function showLocals(): Promise<void> {
  await loadLocals()
  for (const c of localChats()) showLocal(c)
}
/**
 * The latest page of a room: what was loaded before it is dropped (what came while offline may leave a gap), what
 * came after it while it was on its way is kept.
 */
async function loadLatest(id: string): Promise<void> {
  const page = await serverCall('chat.history', { room: id, limit: CHAT_PAGE })
  const last = page.at(-1)?.seq ?? 0
  setMessages(id, mergeMessages(page, messagesOf(id).filter((m) => m.seq > last)))
  const s = new Set(complete.value)
  if (page.length < CHAT_PAGE) s.add(id)
  else s.delete(id)
  complete.value = s
}
/**
 * A server room's messages after `from` (or not older than `notBefore`) as the server has them now — shown in the room
 * too: joined to what was loaded when they meet it, else instead of it (a gap between them would not be seen).
 */
export async function loadSince(id: string, from: number, notBefore: number): Promise<ChatMessage[]> {
  const list = await fetchSince((before) => serverCall('chat.history', { room: id, limit: CHAT_PAGE, ...(before ? { before } : {}) }), from, notBefore)
  if (!list.length) return list
  const have = messagesOf(id)
  const first = list[0].seq
  const last = list[list.length - 1].seq
  const meets = have.some((m) => m.seq === first || m.seq === first - 1)
  setMessages(id, mergeMessages(meets ? have : have.filter((m) => m.seq > last), list))
  if (!meets) {
    const s = new Set(complete.value)
    if (first <= 1) s.add(id)
    else s.delete(id)
    complete.value = s
  }
  return list
}
/** A room's messages loaded once (a block shows it). */
export async function showRoom(id: string): Promise<void> {
  if (!messages.value.has(id) && chatOnline.value && !isHeld(id)) await loadLatest(id)
}
export async function loadOlder(id: string): Promise<void> {
  const have = messages.value.get(id) ?? []
  if (!have.length || complete.value.has(id)) return
  const page = await serverCall('chat.history', { room: id, before: have[0].seq, limit: CHAT_PAGE })
  setMessages(id, mergeMessages(page, messages.value.get(id) ?? []))
  if (page.length < CHAT_PAGE) complete.value = new Set(complete.value).add(id)
}
/** The room the island shows now (its own window: read there, whatever this window does). */
let islandShows = ''
/** The island shows a room now ('' — none). */
export function showInIsland(id: string): void {
  islandShows = id
  if (id) void markRead(id)
}
/** A room is in front of the person: shown in the island, or by a block with this window in front. */
const inSight = (id: string) => islandShows === id || (!document.hidden && watched.has(id))
/** A room read up to its last message — while it is in sight. */
async function markRead(id: string): Promise<void> {
  const r = roomOf(id)
  if (!r || r.readSeq >= r.lastSeq || !inSight(id)) return
  setRoom({ ...r, readSeq: r.lastSeq })
  if (isHeld(id)) await changeLocal(id, (c) => ({ ...c, readSeq: r.lastSeq })).catch(() => undefined)
  else await serverCall('chat.read', { room: id, seq: r.lastSeq }).catch(() => undefined)
}
/** A block shows the room (on screen) / stops showing it. */
export function watchRoom(id: string, on: boolean): void {
  const n = (watched.get(id) ?? 0) + (on ? 1 : -1)
  if (n > 0) watched.set(id, n)
  else watched.delete(id)
  if (on) void markRead(id)
}

/** A message sent — kept here for a local chat; to the server when there is one (else it waits: sent when it is there). */
async function deliver(o: Outgoing): Promise<void> {
  if (!isHeld(o.room) && !chatOnline.value) return
  // (gone meanwhile: sent already, or taken away)
  if (!outbox.value.some((x) => x.clientId === o.clientId)) return
  setFailed(o, {})
  try {
    const r = roomOf(o.room)
    const mentions = o.mentions ?? (r ? mentionsIn(o.text, mentionable(r)) : [])
    const reply = replySeqFor(o.room, o.reply, sentSeqs)
    // (kept here whole: an agent's answer stays the agent's, with its steps)
    const m = isHeld(o.room)
      ? await postToLocal(o.room, meInfo(), { text: o.text, clientId: o.clientId, ...(o.agent ? { agent: o.agent } : {}), ...(o.chain ? { chain: o.chain } : {}), ...(mentions.length ? { mentions } : {}), ...(o.attach ? { attach: o.attach } : {}), ...(o.reply ? { reply: o.reply } : {}) })
      : await serverCall('chat.send', {
          room: o.room,
          text: o.text,
          clientId: o.clientId,
          ...(o.agent ? { agent: o.agent.id } : {}),
          ...(o.chain ? { chain: o.chain } : {}),
          ...(mentions.length ? { mentions } : {}),
          ...(o.attach ? { attach: o.attach } : {}),
          ...(reply ? { reply } : {}),
        })
    arrived({ ...m, clientId: o.clientId })
    received(m)
  } catch (e) {
    const failed = remoteError(e)
    if (isHeld(o.room) || !mayNotHaveCome(e)) return setFailed(o, { failed, refused: true })
    // (offline — it goes with the next connection; online still, unanswered — a little later)
    if (chatOnline.value) setFailed(o, { failed })
    setTimeout(() => deliverInLine(o), RESEND_MS)
  }
}
/** An unanswered message is sent again after this long. */
const RESEND_MS = 20_000
/** Why a message on its way did not go (none — it is going). */
const setFailed = (o: Outgoing, why: Pick<Outgoing, 'failed' | 'refused'>) =>
  void (outbox.value = outbox.value.map((x) => (x.clientId === o.clientId ? { ...x, failed: why.failed, refused: why.refused } : x)))
/** A message on its way came into its room (however it was heard of): no longer on its way; the number it got known. */
function arrived(m: ChatMessage): void {
  const o = m.clientId ? outbox.value.find((x) => x.clientId === m.clientId && x.room === m.room) : undefined
  if (!o) return
  if (o.pseq !== undefined) sentSeqs.set(waitingKey(o.room, o.pseq), m.seq)
  outbox.value = outbox.value.filter((x) => x !== o)
}
/** The messages go one after another (an answer after its question — the server numbers them as they come). */
let line: Promise<void> = Promise.resolve()
const deliverInLine = (o: Outgoing) => void (line = line.then(() => deliver(o)))
/** A message typed sent (empty or too long — not); `reply` — the message it answers. No server — it waits, the agents answer it. */
export function sendMessage(room: string, text: string, reply?: ChatReply): boolean {
  const body = cleanChatText(text)
  if (body === null) return false
  if (!isHeld(room) && !chatOnline.value) {
    const r = roomOf(room)
    const mentions = r ? mentionsIn(body, mentionable(r)) : []
    wait(room, crypto.randomUUID(), { text: body, ...(mentions.length ? { mentions } : {}), ...(reply ? { reply } : {}) })
    return true
  }
  const o: Outgoing = { room, clientId: crypto.randomUUID(), text: body, ...(reply ? { reply } : {}) }
  outbox.value = [...outbox.value, o]
  deliverInLine(o)
  return true
}
export function retryMessage(o: Outgoing): void {
  setFailed(o, {})
  deliverInLine(o)
}
export function discardMessage(o: Outgoing): void {
  outbox.value = outbox.value.filter((x) => x.clientId !== o.clientId)
}
/** When this device last told a room it is typing. */
const typedAt = new Map<string, number>()
/** «Печатает…» told to the room's others — once in a while as one types (they show it a few seconds). */
export function tellTyping(room: string): void {
  const now = Date.now()
  if (!chatOnline.value || isHeld(room) || now - (typedAt.get(room) ?? 0) < TYPING_MS - 500) return
  typedAt.set(room, now)
  void serverCall('chat.typing', { room }).catch(() => undefined)
}
/** Who hears a reaction put — by anyone (one's agents: a reaction on an agent's question may be an answer to it). */
type ReactionHearer = (m: ChatMessage, emoji: string, by: DeviceInfo) => void
const reactionHearers = new Set<ReactionHearer>()
export function onReactionPut(hear: ReactionHearer): () => void {
  reactionHearers.add(hear)
  return () => reactionHearers.delete(hear)
}
/** A reaction of this device's on a message put / taken back (already its — taken back); one put — counted. */
export async function toggleReaction(m: ChatMessage, emoji: string): Promise<void> {
  const mine = !!m.reactions?.[emoji]?.some((d) => d.id === chatMe.value)
  if (!mine) countReaction(emoji)
  if (!isHeld(m.room)) edited(await serverCall('chat.react', { room: m.room, seq: m.seq, emoji, on: !mine }))
  else {
    // a local chat: one's own reactions kept here
    const next = { ...m, reactions: { ...m.reactions, [emoji]: mine ? [] : [meInfo()] } }
    await changeLocal(m.room, (c) => ({ ...c, messages: mergeMessages(c.messages, [next]) }))
    edited(next)
  }
}
/** A message changed (its reactions): shown anew in its room — no unread, no notice; the reactions put — heard. */
function edited(m: ChatMessage): void {
  const put = reactionsPut(messages.value.get(m.room)?.find((x) => x.seq === m.seq), m)
  if (messages.value.has(m.room)) setMessages(m.room, mergeMessages(messages.value.get(m.room)!, [m]))
  for (const p of put) for (const hear of reactionHearers) hear(m, p.emoji, p.by)
  const r = roomOf(m.room)
  if (r?.last?.seq === m.seq) setRoom({ ...r, last: m })
}

/** A message come (an event or the answer to a send): into its room, the room's last message. */
function received(m: ChatMessage): void {
  arrived(m)
  if (messages.value.has(m.room)) setMessages(m.room, mergeMessages(messages.value.get(m.room)!, [m]))
  const r = roomOf(m.room)
  // (a room not known yet: fetched, then the message is told all the same — an agent called in it answers)
  if (!r)
    return void loadRooms()
      .then(() => roomOf(m.room) && listeners.forEach((fn) => fn(m)))
      .catch(() => undefined)
  setRoom(roomWithMessage(r, m, chatMe.value))
  if ((m.author.id !== chatMe.value || m.agent) && typing.value.has(m.room)) {
    const t = new Map(typing.value)
    t.delete(m.room)
    typing.value = t
  }
  void markRead(m.room)
  for (const fn of listeners) fn(m)
}
/** The chat's events of the server. */
const EVENTS: ServerEventHandlers = {
  'chat.message': received,
  'chat.edited': edited,
  'chat.room': setRoom,
  'chat.typing': (p) => setTyping(p.room, p.agent ? `${p.agent.name} работает…` : `${p.device.name} печатает…`),
  // a shared space gone for this device: its chats go with it
  'space.gone': (p) => (chatRooms.value = chatRooms.value.filter((r) => r.space !== p.space)),
}

/** Online (again): the rooms and the loaded messages fetched anew, the messages on their way sent again. */
async function resync(): Promise<void> {
  try {
    await loadRooms()
    // (the rooms gone meanwhile lose their messages; the others' are replaced only once their latest came — a room
    // that fails keeps what it showed, and the rest are fetched anyway)
    messages.value = new Map([...messages.value].filter(([id]) => isHeld(id) || roomOf(id)))
    const loaded = [...messages.value.keys()].filter((id) => !isHeld(id))
    await Promise.allSettled(loaded.map(loadLatest))
    for (const id of watched.keys()) void markRead(id)
  } catch {
    // the next connection tries again
  } finally {
    // (what waits to go goes whatever the fetching did; what the server refused — only by the person's word)
    if (chatOnline.value) for (const o of outbox.value) if (!o.refused) deliverInLine(o)
  }
}

let started = false
/** The window's chat subscriptions (once, from the app's start: a notification may open a chat any time). */
let panelOpens: ((room: string) => boolean) | undefined
/** The chat panel takes the chats it shows when one is asked to open (true — it did). */
export const openChatsInPanel = (fn: (room: string) => boolean): void => void (panelOpens = fn)
export function startChat(): void {
  if (started) return
  started = true
  void window.qa.getSettings().then((s) => (chatPrefs.value = s.chat))
  window.qa.onSettings((s) => (chatPrefs.value = s.chat))
  onServerEvents(EVENTS)
  // (a chat the panel shows — one's own, in no note — opens there; else — in its note)
  window.qa.onChatOpen((room) => void (panelOpens?.(room) || openChat(room).catch(() => undefined)))
  void showLocals().then(() => outbox.value.filter((o) => isHeld(o.room)).forEach(deliverInLine))
  startChatCache({ rooms: chatRooms, messages, kept: (id) => !isHeld(id), fresh: () => serverRooms, show: showCached })
  watch(chatOnline, (on) => on && void resync(), { immediate: true })
  watch(outbox, keepOutbox)
  document.addEventListener('visibilitychange', () => watched.forEach((_n, id) => void markRead(id)))
}
