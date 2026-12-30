import { summary } from '@nb/domain/values'
import { hiddenMask, isLoopItem, noteMaskers, noteReport, noteRun, noteRunsSettled, refreshHidden, runAll, runItemNamed, runItemWhereItStands, runWaitsIn, syncNoteData } from '@nb/engine'
import { restoreHidden } from '@shared/notebook/hiddenFields'
import type { RunTrigger } from '@shared/cronJobs'
import { docLinkPath, shareLinkOf } from '@nb/workspace/docLinks'
import { docs, files, loadTree, openFile, save, setText } from './notebook'
import { MemoryChanged, setDocMemory } from '@nb/workspace/docAiStore'
import { saveAll } from '@nb/workspace/noteDocs'
import { moveVaultItem, removeVaultItem } from '@nb/workspace/noteFiles'
import { agentByOf, agentWrote, agentWroteMemory, type AgentBy } from './agentWrites'
import { withBindingsOf } from '@shared/agent/docBindings'
import { isHeld, postMessage, roomOf, showRoom, talkOf } from './chat'
import { parseChatLink } from '@shared/notebook/links'
import { authorName } from '@shared/transport/chat'
import { itemReport, noteRunsLoaded as runsLoaded, noteTextOf as textOf } from './noteRunAccess'
import { doneText, readPlan } from '@shared/actions/plan'
import { serveOps } from '@shared/serveOps'
import { snapshotNow } from './agent/appContextSources'
import { navigateTo, type NavTarget } from './agent/navigate'
import { askApproval, dropApprovals } from './agent/approvals'
import { askBrowserPanel } from './screenAsk'
import { httpOps } from '../app/http/agentOps'
import { boardOps } from './agent/boardOps'
import { addTab, termLayout } from './terminal'
import { showDockQuietly } from './termDock'
import { sendToFork } from './agentTurns'
import { renameChat } from './chatActions'
import { bindDoc, bindFolder, boundOf, isVaultFolder, unbindAll, unbindDoc, unbindFolder } from './agent/roomDocs'
import { existingNote } from '@shared/agent/notePaths'
import { isPanelMode } from '../app/browser/panels/browserPanels'
import { extensionOps } from './extForms'
import { doneOrWaiting, waitWords } from './runWaitWords'

/**
 * The AI assistants' tools (MCP, served by the main process) work on the notes here — where the editor holds
 * them: the text as typed, the runs and their results shown as they go, saved as usual.
 */
/** How long the results asked for wait for a run of the note going on. */
const RESULTS_WAIT_MS = 5 * 60_000
/** Most messages a chat's link gives the agent. */
const CHAT_READ_MAX = 200

/** The note's values in a line each — a hiding block's masked, every hidden text of the notes too. */
function vars(path: string, text: string): string {
  const ctx = noteRun(path).ctx
  const keys = Object.keys(ctx)
  const maskers = noteMaskers(text)
  const shown = (k: string) => hiddenMask().value(maskers.get(k)?.(ctx[k].value) ?? ctx[k].value)
  return keys.length ? `Переменные: ${keys.map((k) => `${k} = ${summary(shown(k))}`).join('; ')}` : ''
}

/**
 * A note an agent made from a chat, bound to that chat by the app (not left to the AI to ask for): the chat's link and
 * its folders of the computer in the note's properties. The note is made already — a bind that fails leaves it as it is.
 */
async function bindToAgentChat(by: AgentBy | undefined, path: string): Promise<void> {
  const room = by?.room ? roomOf(by.room) : undefined
  if (room) await bindDoc(room, path).catch(() => undefined)
}

const OPS: Record<string,(a: Record<string, unknown>) => Promise<unknown>> = {
  async refresh() {
    await loadTree()
    return true
  },
  async read(a) {
    return textOf(String(a.path))
  },
  /** What was typed written to disk (before a note is read from there: an export). */
  async save() {
    await saveAll()
    return true
  },
  async write(a) {
    const path = String(a.path)
    const by = agentByOf(a)
    const existed = files.value.includes(path)
    // (what the AI read masked and left as it was gets its real values back; the chats and folders the note was bound
    // to stay bound, even when the whole text written anew leaves them out)
    const text = existed ? await textOf(path).then((was) => withBindingsOf(was, restoreHidden(was, String(a.text)))) : String(a.text)
    // (an agent's write goes through the note as typed: a shared one gets its lines marked as the agent's)
    if (docs.has(path) || (by && files.value.includes(path))) {
      const before = await textOf(path)
      setText(path, text)
      if (by) await agentWrote(by, path, before, text)
      await save(path)
    } else await window.qa.vaultWrite(path, text)
    await loadTree()
    if (!existed) await bindToAgentChat(by, path)
    // (an agent writing in the background never switches the note one is in)
    if (a.quiet !== true) openFile(path)
    return path
  },
  async create(a) {
    const text = String(a.text ?? '')
    const path = await window.qa.vaultCreate(String(a.dir ?? ''), 'note', String(a.name), text)
    const by = agentByOf(a)
    if (by) await agentWrote(by, path, '', text)
    await loadTree()
    await bindToAgentChat(by, path)
    if (a.quiet !== true) openFile(path)
    return path
  },
  /** A note or folder moved / renamed as the tree does it (tabs, runs and links follow): its new path. */
  async move(a) {
    return moveVaultItem(String(a.path), String(a.dir ?? ''), a.name === undefined ? undefined : String(a.name))
  },
  /** A note or folder to the recycle bin, as the tree does it. */
  async remove(a) {
    await removeVaultItem(String(a.path))
    return true
  },
  async run(a) {
    const path = String(a.path)
    const text = await textOf(path)
    await runsLoaded(path)
    openFile(path)
    syncNoteData(path, text)
    const want = typeof a.block === 'string' && a.block ? a.block : undefined
    // (who ran it — the agent by its name — goes into the note's journal)
    const trigger: RunTrigger = { by: 'ai', at: Date.now(), who: agentByOf(a)?.name }
    if (!want) {
      // a block waiting for a person (a terminal's password) answers at once — never waited out
      const r = await doneOrWaiting(path, runAll(path, text, trigger))
      if ('wait' in r) return waitWords(text, r.wait)
      const mask = await refreshHidden()
      const n = noteRun(path)
      const stop = n.all?.error ? `\n\n⛔ Прогон остановился на «${n.all.at}»: ${mask.text(n.all.error)}` : ''
      return `${noteReport(path, text)}${stop}\n\n${vars(path, text)}`.trim()
    }
    // any runnable block (HTTP, code, Playwright, SQL, a template) or a loop — by its name or key, where it stands
    const item = runItemNamed(text, want)
    if (!item) throw new Error(`В заметке нет исполняемого блока или цикла «${want}» (name=…)`)
    // (a loop: any of its blocks may ask; a block — itself)
    const r = await doneOrWaiting(path, runItemWhereItStands(path, text, item, trigger), isLoopItem(item) ? undefined : new Set([item.key]))
    if ('wait' in r) return waitWords(text, r.wait)
    await refreshHidden()
    return `${itemReport(path, item)}\n\n${vars(path, text)}`.trim()
  },
  /**
   * A scheduled run: «Выполнить всё» in the background (the note not opened; its `trigger` — the schedule); where
   * it stopped, if it did.
   */
  async cron(a) {
    const path = String(a.path)
    if (!files.value.includes(path)) throw new Error(`Заметки «${path}» нет`)
    const text = await textOf(path)
    await runsLoaded(path)
    await runAll(path, text, a.trigger as RunTrigger)
    const all = noteRun(path).all
    return all?.error ? { error: `«${all.at}»: ${all.error}` } : {}
  },
  /** An agent rewrites a document's memory (docAi). */
  async memory(a) {
    const by = agentByOf(a)
    if (!by) throw new Error('Память документа меняет только ИИ в своём ходе')
    try {
      const m = await setDocMemory(String(a.path), String(a.text), by.name, true, Number(a.base) || 0)
      agentWroteMemory(by)
      return { at: m.at }
    } catch (e) {
      // (changed meanwhile: the memory now and its version — the agent writes anew over it)
      if (e instanceof MemoryChanged) return { changed: e.message, at: e.now?.at ?? 0 }
      throw e
    }
  },
  /** An agent opens a shared note's link (joined by its code when not here). */
  async docLink(a) {
    return docLinkPath(String(a.url), true)
  },
  /** An agent gives a note to a chat: its link (the note shared when it is not). */
  async shareLink(a) {
    return shareLinkOf(String(a.path))
  },
  /** An agent sends a note into a chat as a file (a copy), as its own message. */
  async forward(a) {
    const room = String(a.room)
    if (isHeld(room)) throw new Error('Файлы отправляются через сервер, а этот чат пока только на этом компьютере — дай ссылку [[…]]')
    const file = await window.qa.chatFileFromNotes(room, String(a.path), false)
    const agent = roomOf(room)?.agents?.find((x) => x.id === String(a.agent))
    if (!agent) throw new Error('Этого ИИ нет в чате')
    await postMessage(room, { text: String(a.text ?? ''), agent: { id: agent.id, name: agent.name }, attach: { kind: 'file', title: file.name, data: file } })
    return file.name
  },
  /** The note's latest results — a run of it going on here waited for first (up to RESULTS_WAIT_MS). */
  async report(a) {
    const path = String(a.path)
    await runsLoaded(path)
    const t0 = Date.now()
    // a run waiting for a person is not waited for: said at once (it goes on once they answer)
    const r = await doneOrWaiting(path, noteRunsSettled(path, RESULTS_WAIT_MS))
    const waited = Date.now() - t0
    const waits = runWaitsIn(path)
    const head =
      'wait' in r || waits.length
        ? waitWords(await textOf(path), 'wait' in r ? r.wait : waits[0])
        : !r.done
          ? `Прогон ещё идёт (${Math.round(waited / 60_000)} мин) — результаты на сейчас; итог вернёт note_run, который его запустил`
          : waited > 1000
            ? `Дождался конца прогона (${Math.round(waited / 1000)} с)`
            : ''
    // (the text read after the wait: a run may have given a block its id)
    const text = await textOf(path)
    await refreshHidden()
    return [head, noteReport(path, text), vars(path, text)].filter(Boolean).join('\n\n').trim()
  },
  /** Where the person is now (an agent's app context). */
  async where() {
    return snapshotNow()
  },
  /** An agent's plan of the app's actions (`app_do` — main has checked it): how it went, in words; nothing done — an error. */
  async do(a) {
    const [{ doPlan }, { appAction }] = await Promise.all([import('../app/search/actions/doActions'), import('../app/search/actions/appActions')])
    const plan = readPlan(a.plan)
    const r = await doPlan(plan, 'ai')
    const said = doneText(r, plan, appAction)
    if (r.failed && !r.done.length) throw new Error(said)
    return said
  },
  /** An agent shows the window at a section (and what it opens there): where it is then. */
  async navigate(a) {
    return navigateTo(String(a.section), (a.target ?? {}) as NavTarget)
  },
  /** A chat by its link (the owner's turns only — main checks): its title and latest messages, a line each. */
  async chatRead(a) {
    const id = parseChatLink(String(a.url ?? ''))
    const r = id ? roomOf(id) : undefined
    if (!id || !r) return 'Такого чата нет среди ваших (или нет доступа)'
    await showRoom(id).catch(() => undefined)
    const count = Math.min(CHAT_READ_MAX, Math.max(1, Number(a.count) || 40))
    const lines = talkOf(id)
      .slice(-count)
      .map((m) => `${authorName(m)}: ${m.text}`)
    return `Чат «${r.title}»${r.agents?.length ? ` · ИИ: ${r.agents.map((x) => x.name).join(', ')}` : ''}\n${lines.join('\n') || '(сообщений нет)'}`
  },
  /** An agent's work sent into a fork of its chat (`chat_fork`): the fork. */
  async forkWork(a) {
    return sendToFork({ room: String(a.room), agent: String(a.agent), task: String(a.task), ...(typeof a.title === 'string' ? { title: a.title } : {}) })
  },
  /** The agent's chat renamed (`chat_rename`). */
  async chatRename(a) {
    await renameChat(String(a.room), String(a.title))
    return true
  },
  /**
   * A panel chat's documents changed by its agent (`chat_doc`): a note (by its path or name) or a folder given or taken
   * away, or everything taken away. What the chat has then.
   */
  async chatDoc(a) {
    const room = roomOf(String(a.room))
    if (!room) throw new Error('Этого чата больше нет')
    if (!files.value.length) await loadTree()
    const action = String(a.action ?? 'add')
    const want = String(a.path ?? '').trim().replace(/\/+$/, '')
    if (action === 'clear' || !want) await unbindAll(room.id)
    else {
      const folder = !/\.md$/i.test(want) && isVaultFolder(want) ? want : undefined
      if (folder) (action === 'remove' ? unbindFolder : bindFolder)(room.id, folder)
      else {
        const found = existingNote(want, files.value)
        if ('error' in found) throw new Error(`${found.error}. Новую — note_create, затем chat_doc`)
        await (action === 'remove' ? unbindDoc(room.id, found.path) : bindDoc(room, found.path))
      }
    }
    return boundOf(room.id)
  },
  /** A terminal an agent runs a command in: its tab picked, the terminal on screen (`term_run`). */
  async termShow(a) {
    const id = String(a.id)
    const pane = termLayout.panes.findIndex((p) => p.tabs.includes(id))
    addTab(pane < 0 ? termLayout.cur : pane, id)
    showDockQuietly()
    return true
  },
  // the HTTP section's collection (`http_*`)
  ...httpOps,
  // the notebook's boards (`board_*`): made with one's background, their texts measured
  ...boardOps,
  // the browser extensions' (`ext.app`): their forms, a page made Markdown
  ...extensionOps,
  /** A side panel of the browser shown (the check, the inspector): the section stays as it is. */
  async browserPanel(a) {
    if (!isPanelMode(a.mode)) throw new Error(`Нет панели «${String(a.mode)}»`)
    askBrowserPanel.ask(a.mode)
    return true
  },
  /** An agent's risky step: waits for the person's answer on its card in the chat. */
  async approve(a) {
    return askApproval({ id: String(a.id), turn: String(a.turn), room: String(a.room), agentName: String(a.agentName), tool: String(a.tool), summary: String(a.summary) })
  },
  /** The turn stopped: its cards taken away. */
  async approveGone(a) {
    dropApprovals(String(a.turn))
    return true
  },
}

let on = false
export function startMcpBridge(): void {
  if (on) return
  on = true
  window.qa.onMcpCall(serveOps(OPS, (id, ok, v) => window.qa.mcpReply(id, ok, v)))
  window.qa.mcpReady()
}
