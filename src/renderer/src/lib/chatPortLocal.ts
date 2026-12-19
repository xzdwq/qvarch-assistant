import { resolveWiki } from '@shared/vault'
import type { PlaceFound, PlacedDoc } from '@shared/docBundle'
import type { ChatPort } from '@nb/blocks/chat/chatPort'
import { openNoteAt } from '@nb/workspace/noteGoto'
import { files, loadTree } from '@nb/workspace/vaultTreeStore'
import { agentSteps, agentWork, stopAgentIn } from './agentTurns'
import { chatMe, chatOnline, chatPrefs, discardMessage, isComplete, isHeld, loadOlder, messagesOf, pendingOf, retryMessage, roomOf, sendMessage, showRoom, tellTyping, toggleReaction, typingIn } from './chat'
import { notesToNotebook, sendFile, sendNotes, sendVoice } from './chatFiles'
import { openUrl } from './links'
import { openNote } from './mentions'
import { closeHarness, confirmHarness, harnessGuides, harnessRunOf, harnessSettingsOf, isBusy, replanHarness, resumeHarness, saveRoomHarnessSettings, startHarness, stopHarness } from './harness/harnessDriver'

/** Notes taken from a chat are still in the notebook (the main one; a folder with none — any of its documents). */
const inNotebook = (p: PlacedDoc) => (p.main ? files.value.includes(p.main) : !!p.folder && files.value.some((x) => x.startsWith(`${p.folder}/`)))
/** What became of notes taken from a chat, in words. */
const PLACED_SAID: Record<PlaceFound | 'made', (r: PlacedDoc) => string> = {
  original: (r) => (r.folder ? `Ваша папка «${r.folder}» — открыт оригинал` : 'Ваш документ — открыт оригинал'),
  taken: (r) => (r.folder ? `Уже в Блокноте: папка «${r.folder}»` : 'Уже в Блокноте — открыт'),
  made: (r) => (r.folder ? `Добавлено в Блокнот: папка «${r.folder}»` : 'Добавлено в Блокнот'),
}

/** The main window's chats as its chat parts see them: the chats themselves (lib/chat), the agents, the notebook. */
export const chatPortLocal: ChatPort = {
  me: chatMe,
  online: chatOnline,
  prefs: chatPrefs,
  roomOf,
  messagesOf,
  pendingOf,
  isComplete,
  typingIn,
  workingIn: (id) => {
    const w = agentWork.value.get(id)
    if (!w) return undefined
    // (its step now, if its turn has told one)
    const s = agentSteps.value.get(id)
    return s?.turn === w.turn ? { name: w.name, ...(s.tool ? { tool: s.tool } : {}), ...(s.waiting ? { waiting: true } : {}) } : { name: w.name }
  },
  isHeld,
  show: showRoom,
  loadOlder,
  send: sendMessage,
  sendFile,
  sendVoice,
  sendNotes,
  retry: retryMessage,
  discard: discardMessage,
  tellTyping,
  react: toggleReaction,
  stopAgent: stopAgentIn,
  async follow(l) {
    if (l.kind !== 'note') return openUrl(l.target)
    if (!files.value.length) await loadTree()
    const path = resolveWiki(l.target, files.value)
    if (path) await openNoteAt(path, l.section)
  },
  async takeNotes(room, f, own) {
    if (!files.value.length) await loadTree()
    const r = await notesToNotebook(room, f, own, inNotebook)
    if (!r.found) await loadTree()
    if (r.main) await openNote(r.main)
    return PLACED_SAID[r.found ?? 'made'](r)
  },
  harness: {
    runOf: harnessRunOf,
    busy: isBusy,
    canStart: (id) => !!roomOf(id)?.agents?.some((a) => a.owner === chatMe.value),
    start: startHarness,
    confirm: confirmHarness,
    guides: () => harnessGuides.value,
    replan: replanHarness,
    stop: stopHarness,
    resume: resumeHarness,
    close: closeHarness,
    settingsOf: harnessSettingsOf,
    setSettings: saveRoomHarnessSettings,
  },
}
