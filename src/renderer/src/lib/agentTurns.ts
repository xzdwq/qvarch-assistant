import { computed, shallowRef, watch } from 'vue'
import { agentsCalled, chainAfter, reactionCall, reactionKey, type Caller } from '@shared/agent/trigger'
import type { DeviceInfo } from '@shared/transport/protocol'
import { STOPPED, type TraceLine } from '@shared/agent/agentLoop'
import type { TurnAnswer } from '@shared/agent/turn'
import type { HarnessTold } from '@shared/agent/harness/model'
import { ATTACH_MAX, attachBytes, authorName, CHAT_TEXT_MAX, mentionable, mentionsIn, replyOf, type ChatAttach, type ChatMessage, type ChatRoom } from '@shared/transport/chat'
import { docTurnOf } from '@shared/agent/docAi'
import { notesWritten } from '@shared/agent/touches'
import { leftOverText } from '@shared/agent/openTurn'
import { joinsTurn, missedSteers, roomWorking, type AgentAtWork, type AgentStepNote } from '@shared/agent/steer'
import { addDocTurn } from '@nb/workspace/docAiStore'
import { useTransport } from './transport'
import { isRecord, readStored, writeStored } from './storedRef'
import { loadAgents, profileOfAgentId, tidyAgentsIn } from './agents'
import { turnRequestFor } from './agentContext'
import { refreshHidden } from '@nb/engine'
import { noteRunsLoaded } from './noteRunAccess'
import { takeTurnWrites } from './agentWrites'
import { endWork, rememberTurn, tellWork } from './agent/workFeed'
import { parseDocLink, withPlaces, type NoteLinkRef } from '@shared/notebook/links'
import { resolveWiki } from '@shared/vault'
import { docPaths } from '@nb/workspace/sharedDocs'
import { files } from './notebook'
import { bindWritten } from './agent/roomDocs'
import { answeredBefore, chatMe, chatOnline, chatRooms, isHeld, keepRefused, loadSince, onReactionPut, onRoomMessage, talkOf, postMessage, roomOf, tellAgentWorking } from './chat'
import type { LocalPost } from '@shared/transport/localChat'
import { missedCalls, nextHandled } from '@shared/agent/missedCalls'
import { forkChat, renameChat } from './chatActions'
import { forkReportText, forkTaskText } from '@shared/agent/forkWork'
import { questionTitle, wantsTitle } from '@shared/agent/chatTitle'

/**
 * This person's agents at work in the chats: a message calling one (by its owner, or by anyone where the chat allows)
 * starts its turn — one at a time per agent, the others wait; while it works the room sees «работает…»; its answer
 * (and the steps it took, folded) goes to the chat as the agent's message.
 */
interface Job {
  room: ChatRoom
  message: ChatMessage
  caller: Caller
  /** A harness turn: what it is told besides; its answer goes back to the harness (not into the chat). */
  harness?: { told: HarnessTold; checks?: Array<{ path: string; block: string }>; done: (a: TurnAnswer) => void }
  /** Work sent into a fork: the chat it came from — its result goes back there (and this turn sends no forks). */
  reportTo?: string
  /** The person the agent's message (`message`) answered put this reaction on it instead of words. */
  reaction?: { emoji: string; by: string }
}
/**
 * The harness running in a room takes the person's messages there (an answer to its question, a hint meanwhile): the
 * agent it calls is not called by them as well (its id; none — nothing taken).
 */
let harnessTakes: ((m: ChatMessage, room: ChatRoom) => string | undefined) | undefined
export const routeToHarness = (fn: typeof harnessTakes) => void (harnessTakes = fn)
/**
 * A harness turn of an agent: in line with its other turns (one at a time per agent), told what the harness says
 * (`told`), asked by `message` (the harness's line); its answer comes back here, the chat gets nothing of it.
 */
export function harnessTurn(agent: string, room: ChatRoom, message: ChatMessage, caller: Caller, told: HarnessTold, checks: Array<{ path: string; block: string }> = []): Promise<TurnAnswer> {
  return new Promise((done) => enqueue(agent, { room, message, caller, harness: { told, checks, done } }))
}
/** The agents' turns going on now, by turn (several agents may work in one room at once; each may be stopped). */
export const agentWork = shallowRef(new Map<string, AgentAtWork>())
/** What each turn is doing now (its last step told: a tool, a wait for a yes, thinking), by turn. */
export const agentSteps = shallowRef(new Map<string, AgentStepNote>())
/** The turns going on in a room. */
export const workIn = (room: string): AgentAtWork[] => [...agentWork.value.values()].filter((w) => w.room === room)
/** A room's agents at work as one line (none — no turn there). */
export const workingIn = (room: string) => roomWorking(workIn(room), agentSteps.value)
/** The rooms some agent of this person works in now. */
export const roomsAtWork = computed(() => new Set([...agentWork.value.values()].map((w) => w.room)))
const without = <T>(m: ReadonlyMap<string, T>, key: string) => {
  const n = new Map(m)
  n.delete(key)
  return n
}
/**
 * What was written to a turn going on, in order, by the turn (the ones its model never read are answered by a turn of
 * their own); none in a place — a fork's report: told in the chat already, it asks for no answer.
 */
const steered = new Map<string, Array<Job | undefined>>()
const steeredInto = (turn: string, job?: Job) => void steered.set(turn, [...(steered.get(turn) ?? []), job])
/** An agent's line in a chat: the job done now (`stopped` — by the person, maybe before its turn began), the ones waiting. */
interface Queue {
  now?: { job: Job; stopped?: boolean }
  jobs: Job[]
}
const queues = new Map<string, Queue>()
const stoppedAnswer = (): TurnAnswer => ({ text: '', trace: [], error: STOPPED, stopped: true })
/**
 * Messages already looked at, by the writer's own id (a message comes as the answer to a send and as an event; one
 * written with no server — first as waiting, then as the server's).
 */
const seen = new Set<string>()
const seenKey = (m: ChatMessage) => m.clientId ?? m.id
const TYPING_EVERY = 2500

function consider(m: ChatMessage): void {
  // (seen as waiting, now with the server's number: the mark goes by the number)
  const mark = nextHandled(handled[m.room], m.seq)
  if (mark !== undefined) handle(m.room, mark)
  if (seen.has(seenKey(m))) return
  seen.add(seenKey(m))
  const room = roomOf(m.room)
  if (!room) return
  const taken = harnessTakes?.(m, room)
  for (const c of agentsCalled(m, room, chatMe.value)) if (c.agent !== taken) void steerOrEnqueue(c.agent, { room, message: m, caller: c.caller })
}
/** The reactions answered already (one answer per message and emoji — kept after a restart too). */
const ANSWERED_KEY = 'qa.agent.reactionAnswers'
const ANSWERED_MAX = 500
const isKeys = (v: unknown): v is string[] => Array.isArray(v) && v.every((k) => typeof k === 'string')
/**
 * A reaction on one's agent's last message in a room by the person it answered (it asked, it waits): the answer — its
 * turn, once per emoji there. Anyone else's, an older message's, one put while the agent works there — only seen (the
 * agent reads the reactions in the discussion).
 */
function considerReaction(m: ChatMessage, emoji: string, by: DeviceInfo): void {
  const room = roomOf(m.room)
  const call = room && reactionCall(m, by, talkOf(m.room), room, chatMe.value)
  if (!room || !call || workIn(room.id).some((w) => w.agent === call.agent)) return
  const answered = readStored(ANSWERED_KEY, [], isKeys)
  const key = reactionKey(m, emoji)
  if (answered.includes(key)) return
  writeStored(ANSWERED_KEY, [...answered, key].slice(-ANSWERED_MAX))
  enqueue(call.agent, { room, message: m, caller: call.caller, reaction: { emoji, by: by.name } })
}
/**
 * A message to an agent already at work in this room: given to its turn (its model reads it at the next step) when
 * the turn takes news; else (or too late) — a turn of its own after this one.
 */
async function steerOrEnqueue(agent: string, job: Job): Promise<void> {
  const w = workIn(job.room.id).find((x) => joinsTurn(x, { agent, caller: job.caller }))
  if (w && (await window.qa.agentSteer(w.turn, authorName(job.message), job.message.text).catch(() => false))) {
    steeredInto(w.turn, job)
    return
  }
  enqueue(agent, job)
}

// ---------- the calls missed while the app was closed or offline ----------
/** Each room's last message the agents looked at with nothing left out before it (kept over a restart). */
const HANDLED_KEY = 'qa.agents.handled'
const handled = readStored(HANDLED_KEY, {} as Record<string, number>, (v): v is Record<string, number> => isRecord(v))
/** A call older than this is not answered late (the talk went on without it). */
const LATE_MAX = 24 * 3600_000
function handle(room: string, seq: number): void {
  if ((handled[room] ?? 0) >= seq) return
  handled[room] = seq
  writeStored(HANDLED_KEY, handled)
}
/** The rooms that are no more (left, deleted) forgotten; an empty list (not loaded yet) forgets nothing. */
function forgetGoneRooms(rooms: readonly ChatRoom[]): void {
  if (!rooms.length) return
  const ids = new Set(rooms.map((r) => r.id))
  const gone = Object.keys(handled).filter((id) => !ids.has(id))
  if (!gone.length) return
  for (const id of gone) delete handled[id]
  writeStored(HANDLED_KEY, handled)
}
/**
 * The rooms with one's agents caught up: calls that came while the app was away — each agent answers once per room,
 * the latest call (with all the talk since in its context). A room met first, or with none of one's agents — from now
 * on only.
 */
function catchUp(rooms: readonly ChatRoom[]): void {
  forgetGoneRooms(rooms)
  for (const r of rooms) {
    if (isHeld(r.id)) continue
    if (handled[r.id] === undefined || !myAgentsIn(r).length) handle(r.id, r.lastSeq)
    else if (r.lastSeq > handled[r.id]) void catchUpRoom(r.id)
  }
}
/** The rooms being caught up now (each once at a time). */
const catching = new Set<string>()
/**
 * What a room got after its mark, read from the server and looked at; the mark moves only then — a failure leaves it,
 * the next connection (or the room's next change) tries again.
 */
async function catchUpRoom(id: string): Promise<void> {
  if (catching.has(id)) return
  catching.add(id)
  try {
    for (let room = roomOf(id); room && chatOnline.value && room.lastSeq > handled[id]; room = roomOf(id)) {
      const from = handled[id]
      const upto = room.lastSeq
      const notBefore = Date.now() - LATE_MAX
      const list = await loadSince(id, from, notBefore)
      const late = missedCalls(list, { room, me: chatMe.value, from, notBefore, seen: (m) => seen.has(seenKey(m)), talk: talkOf(id) })
      for (const m of list) if (m.seq > from) seen.add(seenKey(m))
      handle(id, Math.max(upto, list.at(-1)?.seq ?? 0))
      for (const [agent, call] of late) enqueue(agent, { room, ...call })
    }
  } catch {
    // (no connection, no answer: the mark is where it was)
  } finally {
    catching.delete(id)
  }
}
/**
 * A turn in line: one line per agent and chat — its turns in a chat one after another, its chats side by side (an
 * agent's work in two chats, a fork's work, go on at once).
 */
function enqueue(agent: string, job: Job): void {
  const key = `${agent}\u0000${job.room.id}`
  const q: Queue = queues.get(key) ?? { jobs: [] }
  queues.set(key, q)
  q.jobs.push(job)
  if (!q.now) void drain(agent, q)
}
async function drain(agent: string, q: Queue): Promise<void> {
  for (let job = q.jobs.shift(); job; job = q.jobs.shift()) {
    const now = { job }
    q.now = now
    await runTurn(agent, now).catch((e: unknown) => now.job.harness?.done({ text: '', trace: [], error: e instanceof Error ? e.message : String(e) }))
  }
  q.now = undefined
}

async function runTurn(agent: string, now: NonNullable<Queue['now']>): Promise<void> {
  const { job } = now
  await loadAgents()
  const profile = profileOfAgentId(agent)
  // (the profile deleted in the settings: the agent stays in chats until taken out, it does not answer)
  if (!profile) return job.harness?.done({ text: '', trace: [], error: 'Этого ИИ больше нет в настройках' })
  const room = roomOf(job.room.id) ?? job.room
  const turn = crypto.randomUUID()
  agentWork.value = new Map(agentWork.value).set(turn, { room: room.id, agent, name: profile.name, turn, caller: job.caller, since: Date.now() })
  const tell = () => tellAgentWorking(room.id, { id: agent, name: profile.name })
  tell()
  const ticker = setInterval(tell, TYPING_EVERY)
  const t0 = Date.now()
  let answer: TurnAnswer
  let docPath: string | undefined
  try {
    const req = { ...(await turnRequestFor({ turn, room, message: job.message, profile, caller: job.caller, ...(job.reaction ? { reaction: job.reaction } : {}) })), ...(job.reportTo ? { forked: true } : {}) }
    docPath = req.doc?.path
    // (the document's hidden values known to the main process before the model is given it)
    if (docPath) await noteRunsLoaded(docPath)
    await refreshHidden()
    // (stopped while it was being prepared: the main process knows no such turn yet — it is not started)
    if (now.stopped) answer = stoppedAnswer()
    else answer = await window.qa.agentRun(job.harness ? { ...req, harness: { ...job.harness.told, ...(job.harness.checks?.length ? { checks: job.harness.checks } : {}) } } : req)
  } catch (e) {
    answer = { text: '', trace: [], error: e instanceof Error ? e.message : String(e) }
  } finally {
    clearInterval(ticker)
    agentWork.value = without(agentWork.value, turn)
    if (agentSteps.value.has(turn)) agentSteps.value = without(agentSteps.value, turn)
    endWork(turn)
  }
  // messages written meanwhile that its model never read — answered by a turn of their own, after this one: called by
  // the last of them, the others in its context (stopped by the person — dropped, as the ones waiting in line)
  const late = missedSteers(steered.get(turn) ?? [], answer.steerMissed).findLast((j) => !!j)
  steered.delete(turn)
  if (late && !answer.stopped) enqueue(agent, late)
  const wrote = takeTurnWrites(turn)
  const name = nameIn(room.id, agent, profile.name)
  // the turn into the journal of its document and of every note it made or changed (what the people see of the AI's
  // work there — a panel chat's note made during the turn too)
  const journals = new Set([...(docPath ? [docPath] : []), ...notesWritten(answer.touches ?? []).filter((p) => files.value.includes(p))])
  const logged = docTurnOf({ id: turn, at: t0, ms: Date.now() - t0, agent: name, owner: chatMeName(), asker: authorName(job.message), question: job.message.text, trace: answer.trace, wrote: wrote.lines, error: answer.stopped ? undefined : answer.error, stopped: answer.stopped, memory: wrote.memory, touches: answer.touches, steps: answer.steps, usage: answer.usage })
  for (const p of journals) void addDocTurn(p, logged).catch(() => undefined)
  // (the notes it made or changed are the chat's from now on: their properties get its link)
  void bindWritten(roomOf(room.id) ?? room, notesWritten(answer.touches ?? []).filter((p) => files.value.includes(p)))
  if (job.harness) return job.harness.done(answer)
  const posted = await post({ id: agent, name }, room, job.message, { ...answer, text: withPlaces(answer.text, placesOf(wrote.places)) })
  if (posted) rememberTurn(posted, turn, answer.steps ?? [])
  // (a fork's work done: its result back where it was sent from)
  if (job.reportTo && roomOf(job.reportTo)) await reportFork(job.reportTo, agent, nameIn(job.reportTo, agent, profile.name), forkReportText(roomOf(room.id) ?? room, answer).slice(0, CHAT_TEXT_MAX))
  if (job.caller === 'owner' && !job.reaction && !answer.error && !answer.stopped && answer.text.trim()) nameRoom(room.id, profile.id, job.message.text, answer.text)
}
/** The rooms being named now (one naming at a time: two agents answering at once ask once). */
const naming = new Set<string>()
/** A chat still with the name it was made with: named by the AI that answered (the person's own name never replaced). */
function nameRoom(room: string, profile: string, question: string, answer: string): void {
  const r = roomOf(room)
  if (!r || !wantsTitle(r.title) || naming.has(room)) return
  naming.add(room)
  void window.qa
    .agentTitle(profile, question, answer)
    .catch(() => '')
    // (no model's name: the question's first words — a chat never stays «Новый чат» after its first answer)
    .then((t) => t || questionTitle(question))
    .then((title) => {
      const now = roomOf(room)
      return title && now && wantsTitle(now.title) ? renameChat(room, title) : undefined
    })
    .catch(() => undefined)
    .finally(() => naming.delete(room))
}
/** This person's name (whose agents these are). */
const chatMeName = () => useTransport().value.name || 'владелец'
/** A link of the answer to a note the turn wrote: the place it wrote there. */
const placesOf =
  (wrote: Map<string, string>) =>
  (l: NoteLinkRef): string | undefined => {
    if (!wrote.size) return undefined
    const path = l.kind === 'note' ? resolveWiki(l.target, files.value) : l.kind === 'doc' ? docPaths.get(parseDocLink(l.target)?.doc ?? '') : undefined
    return path ? wrote.get(path) : undefined
  }
/** An agent's name in a room (the server may have made it unique there). */
const nameIn = (room: string, agent: string, fallback: string) => roomOf(room)?.agents?.find((a) => a.id === agent)?.name ?? fallback

/** The answer as the agent's message: its words (an error said plainly), a note under them, its steps folded. */
async function post(agent: { id: string; name: string }, room: ChatRoom, asked: ChatMessage, a: TurnAnswer): Promise<ChatMessage | void> {
  const words = a.text.trim() || (a.error ? `Не получилось ответить: ${a.error}` : 'Ответа нет.')
  const note = a.note && a.text.trim() ? `\n\n(${a.note})` : ''
  const text = `${words}${note}`.slice(0, CHAT_TEXT_MAX)
  const now = roomOf(room.id) ?? room
  const mentions = mentionsIn(text, mentionable(now)).filter((id) => id !== agent.id)
  const attach = traceAttach(a.trace)
  // (the message comes back to the listeners: another agent it mentions is called then)
  // (an answer to the message that called it — as people answer in a chat)
  return postKept(room.id, { text, agent, chain: chainAfter(asked), reply: replyOf(asked), ...(mentions.length ? { mentions } : {}), ...(attach ? { attach } : {}) })
}
/** An agent's message posted; refused by the server — kept in the room with why (the work behind it is not lost). */
const postKept = (room: string, p: LocalPost): Promise<ChatMessage | void> => postMessage(room, p).catch((e: unknown) => keepRefused(room, p, e))
/** The steps as an attachment (the last ones dropped to fit). */
function traceAttach(trace: TraceLine[]): ChatAttach | undefined {
  for (let n = trace.length; n > 0; n--) {
    const a: ChatAttach = { kind: 'trace', title: 'Шаги ИИ', data: trace.slice(0, n) }
    if (attachBytes(a) <= ATTACH_MAX) return a
  }
  return undefined
}

/**
 * A room's agents stopped: every turn going on there (each answers what it had) and the turns still waiting in line
 * for it dropped (a harness's — told it was stopped, so its run does not go on behind the person's back).
 */
export function stopAgentIn(room: string): void {
  for (const w of workIn(room)) window.qa.agentStop(w.turn)
  for (const q of queues.values()) {
    if (q.now?.job.room.id === room) q.now.stopped = true
    const gone = q.jobs.filter((j) => j.room.id === room)
    if (!gone.length) continue
    q.jobs = q.jobs.filter((j) => j.room.id !== room)
    for (const j of gone) j.harness?.done(stoppedAnswer())
  }
}
/**
 * An agent's work sent into a fork of its chat (its tool `chat_fork`): the fork made (one's own, the same folder), the
 * task its first message, a turn of the agent there — at once, beside the turn that sent it. The fork's link.
 */
export async function sendToFork(o: { room: string; agent: string; task: string; title?: string }): Promise<{ id: string; title: string }> {
  const from = roomOf(o.room)
  const profile = profileOfAgentId(o.agent)
  if (!from || !profile) throw new Error('Чата или ИИ больше нет')
  const fork = await forkChat(o.room)
  const title = o.title?.trim()
  if (title) await renameChat(fork.id, title).catch(() => undefined)
  const agent = { id: o.agent, name: nameIn(fork.id, o.agent, profile.name) }
  const message = await postMessage(fork.id, { text: forkTaskText(o.task, from.title), agent })
  enqueue(o.agent, { room: roomOf(fork.id) ?? fork, message, caller: 'owner', reportTo: o.room })
  return { id: fork.id, title: roomOf(fork.id)?.title ?? fork.title }
}
/** A fork's result in the chat it was sent from; the agent's turn there still going — given to it as well. */
async function reportFork(room: string, agent: string, name: string, text: string): Promise<void> {
  await postKept(room, { text, agent: { id: agent, name } })
  const w = workIn(room).find((x) => x.agent === agent)
  if (w && (await window.qa.agentSteer(w.turn, name, text).catch(() => false))) steeredInto(w.turn)
}
/** Whether one of this device's agents is in a room. */
const myAgentsIn = (room: ChatRoom) => (room.agents ?? []).filter((a) => a.owner === chatMe.value)

let started = false
/** The agents listen to the chats (once, in the main window). */
/** The turns the app's last closing cut: their agents say so in their rooms (once), so nobody waits for an answer. */
async function tellCutTurns(): Promise<void> {
  for (const t of await window.qa.agentLeftOver()) {
    if (!t.agent) continue
    await postMessage(t.room, { text: leftOverText(t), agent: { id: t.agent, name: nameIn(t.room, t.agent, t.agentName) } }).catch(() => undefined)
  }
}

export function startAgents(): void {
  if (started) return
  started = true
  void loadAgents().catch(() => undefined)
  void tellCutTurns().catch(() => undefined)
  window.qa.onAgentStep((s) => {
    // (a step of a turn already over — not shown)
    if (!agentWork.value.has(s.turn)) return
    agentSteps.value = new Map(agentSteps.value).set(s.turn, s)
  })
  // (a step told after the turn's end — not shown)
  window.qa.onAgentWork((n) => agentWork.value.has(n.turn) && tellWork(n))
  // (questions of the last run still waiting to go, their answers after them: not answered again once they are sent)
  for (const o of answeredBefore()) seen.add(o.clientId)
  onRoomMessage(consider)
  onReactionPut(considerReaction)
  watch(chatRooms, (rooms) => {
    catchUp(rooms)
    // (one's agents in line with the profiles: a deleted one's never hangs in a chat; profiles unread — nothing done)
    void tidyAgentsIn(rooms).catch(() => undefined)
  })
}
