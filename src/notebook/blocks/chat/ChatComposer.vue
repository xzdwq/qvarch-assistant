<script setup lang="ts">
/**
 * What one writes into a room, as messengers have it: the message answered (over the input, ✕ — not answering), the
 * members to mention, the files going with it, a round input; an empty input — the microphone (a voice message:
 * recorded, then sent or dropped), else — send.
 */
import { computed, nextTick, ref, watch } from 'vue'
import type { ChatSendKey } from '@shared/transport/constants'
import { cleanChatText, callable, clockSec, type ChatReply } from '@shared/transport/chat'
import { remoteError } from '@shared/remoteError'
import Icon from '@renderer/components/Icon.vue'
import { useEscLayer } from '@renderer/lib/usePopover'
import { useDraft } from '@renderer/lib/drafts'
import Popover from '@renderer/components/Popover.vue'
import { useNarrow } from '@renderer/lib/useNarrow'
import ChatComposerTools from './ChatComposerTools.vue'
import { useChatPort } from './chatPort'
import { draftIcon, draftName, draftPicture, useChatDrafts, type ChatDraft } from './useChatDrafts'
import { useMentionInput } from './useMentionInput'
import { useVoiceRecord } from './useVoiceRecord'
import { pickedIn } from './pickedAddressees'
import { addresseeIn, withAddressee } from '@shared/transport/chatAddressees'
import { noteMention, type MentionItem, type MentionKind } from '@shared/agent/mentionSources'
import { placeName } from '@shared/agent/places'
import { places as pinnedPlaces } from '@renderer/lib/agent/places'
import { files as noteFiles, loadTree } from '@nb/workspace/vaultTreeStore'

const props = defineProps<{ room: string }>()
const reply = defineModel<ChatReply | undefined>('reply')
const emit = defineEmits<{ sent: [] }>()
const chat = useChatPort()
const { me, online: chatOnline, prefs: chatPrefs } = chat

const input = ref<HTMLTextAreaElement>()
// (not sent yet — kept for the room: back from another note or section, after a restart too)
const text = useDraft(() => `chat:${props.room}`, { keep: true })
// (the people, one's own agents and the others' ones open to all: mentioned by «@»)
const members = computed(() => {
  const r = chat.roomOf(props.room)
  return r ? callable(r, me.value) : []
})
// (the AI picked at the input: every message goes to it — its `@Имя` put in front when sent; an agent called in the text wins)
const roomAgents = computed(() => chat.roomOf(props.room)?.agents ?? [])
/** The agents one may call here: one's own, the others' ones open to all. */
const agents = computed(() => roomAgents.value.filter((a) => a.owner === me.value || a.open))
/** One's own AI is here: «@» offers what it can read too — notes (by `[[link]]`) and the pinned folders. */
const ownAgent = computed(() => agents.value.some((a) => a.owner === me.value))
const memberItems = computed<MentionItem[]>(() => members.value.filter((d) => d.id !== me.value).map((d) => ({ kind: 'member', id: d.id, label: d.name })))
const noteItems = computed(() => (ownAgent.value ? noteFiles.value.map(noteMention) : []))
const placeItems = computed<MentionItem[]>(() => (ownAgent.value ? pinnedPlaces.value.map((p) => ({ kind: 'place', id: p, label: placeName(p), hint: p })) : []))
const mention = useMentionInput(text, input, { member: () => memberItems.value, note: () => noteItems.value, place: () => placeItems.value })
// (the notes' list read once if nobody has yet: the notebook not opened since the start)
watch(
  () => ownAgent.value && text.value.includes('@'),
  (on) => void (on && !noteFiles.value.length && loadTree().catch(() => undefined)),
)
/** Each kind's look in the «@» list. */
const MENTION_ICONS: Record<MentionKind, string> = { member: 'users', note: 'note', place: 'folder' }
const mentionOpen = computed({ get: () => mention.options.value.length > 0, set: (on) => void (on || mention.dismiss()) })
/** What is sent, addressed to the AI picked (nothing typed — as is: a mention alone is no message; files and voices take it). */
const addressed = (t: string, alone = false) => (t.trim() || alone ? withAddressee(t, addresseeIn(pickedIn(props.room), agents.value), roomAgents.value) : t)

/** Each send key's: the key combination that sends. */
const SENDS: Record<ChatSendKey, (e: KeyboardEvent) => boolean> = {
  enter: (e) => !e.shiftKey && !e.ctrlKey,
  ctrlEnter: (e) => e.ctrlKey,
}
function onKey(e: KeyboardEvent): void {
  // «@»'s list first: its arrows, Enter, Esc
  if (mention.onKey(e)) return
  if (e.key !== 'Enter' || e.isComposing || !SENDS[chatPrefs.value.sendKey](e)) return
  e.preventDefault()
  submit()
}
// ---------- what goes with the message: files, notes / folders of the notebook ----------
const { drafts, refused, add: addDrafts, addNotes, remove: removeDraft, onPaste, onDragOver, onDrop: dropFiles } = useChatDrafts()
/** Words put where the caret is (the input focused after). */
function insertText(words: string): void {
  const el = input.value
  const at = el?.selectionStart ?? text.value.length
  const to = el?.selectionEnd ?? at
  const before = text.value.slice(0, at)
  const pad = before && !/\s$/.test(before) ? ' ' : ''
  text.value = `${before}${pad}${words}${text.value.slice(to)}`
  void nextTick(() => {
    const caret = at + pad.length + words.length
    el?.focus()
    el?.setSelectionRange(caret, caret)
  })
}
/** Files dropped: sent with the message; with Alt — their paths written in instead (a reference the agent reads). */
function onDrop(e: DragEvent): void {
  const files = e.dataTransfer?.files
  if (!e.altKey || !files?.length) return dropFiles(e)
  e.preventDefault()
  e.stopPropagation()
  insertText([...files].map((f) => window.qa.pathForFile(f)).filter(Boolean).join(' '))
}
defineExpose({ onDragOver, onDrop, focus: () => input.value?.focus() })
const sending = ref(false)
const sendError = ref('')
/** Something sent: the answer is done, the room shows its end. */
function done(): void {
  reply.value = undefined
  emit('sent')
}
/** A sending step: busy meanwhile, a failure said. */
async function withSending(fn: () => Promise<void>): Promise<void> {
  sending.value = true
  sendError.value = ''
  try {
    await fn()
    done()
  } catch (e) {
    sendError.value = remoteError(e)
  } finally {
    sending.value = false
  }
}
/** Each draft's way into the room (a note / a folder — packed into one file as it goes). */
function sendDraft(d: ChatDraft, words: string, answer?: ChatReply): Promise<void> {
  switch (d.kind) {
    case 'file':
      return chat.sendFile(props.room, d.file, words, answer)
    case 'notes':
      return chat.sendNotes(props.room, d.rel, d.withRuns, words, answer)
  }
}
/** The attachments go one by one (each a message, the words and the answer with the first); one failed — it and the rest stay to retry. */
function sendDrafts(): Promise<void> {
  const words = cleanChatText(addressed(text.value, true)) ?? ''
  if (text.value.trim() && !words) return Promise.resolve(void (sendError.value = 'Сообщение слишком длинное'))
  let first = true
  return withSending(async () => {
    for (const d of [...drafts.value]) {
      // (the words and the addressees go with the first one only)
      await sendDraft(d, first ? words : '', reply.value)
      first = false
      text.value = ''
      reply.value = undefined
      removeDraft(d)
    }
  })
}
// ---------- harness: the message is the goal of a run (the agent plans, works and checks until it is done) ----------
const harness = chat.harness
const harnessOn = ref(false)
/** The harness may be started here: one's own agent is in the room, no run is going on. */
const canHarness = computed(() => {
  const run = harness?.runOf(props.room)
  return !!harness?.canStart(props.room) && (!run || run.phase === 'done' || run.phase === 'stopped')
})
watch(canHarness, (can) => !can && (harnessOn.value = false))
function startHarness(): void {
  const why = harness?.start(props.room, text.value)
  if (why) return void (sendError.value = why)
  text.value = ''
  harnessOn.value = false
  sendError.value = ''
  done()
}
function submit(): void {
  if (sending.value) return
  if (harnessOn.value && canHarness.value) return startHarness()
  if (drafts.value.length) return void sendDrafts()
  if (chat.send(props.room, addressed(text.value), reply.value)) {
    text.value = ''
    done()
  }
}
// ---------- a voice message ----------
// (the mentions typed go with it as its words: those mentioned are told)
const voice = useVoiceRecord((blob, sec) =>
  withSending(async () => {
    await chat.sendVoice(props.room, blob, sec, reply.value, addressed(text.value.trim(), true))
    text.value = ''
  }),
)
useEscLayer(voice.recording, voice.cancel)
const canVoice = computed(() => !chat.isHeld(props.room) && chatOnline.value)
const empty = computed(() => !text.value.trim() && !drafts.value.length)
/** Nothing typed but mentions (`@Имя`): a voice message may go — with them. */
const onlyMentions = computed(() => !drafts.value.length && !members.value.reduce((t, m) => t.split(`@${m.name}`).join(''), text.value).trim())
// (an answer picked: the input is where one writes it)
watch(reply, (r) => r && void nextTick(() => input.value?.focus()))

// ---------- narrow: the buttons beside the input go into one ----------
/** The input row narrower than this — compact (its buttons in one menu). */
const COMPACT_BELOW = 560
/** The compact menu's width: room for every button in one line (the AI's chip is the widest). */
const TOOLS_WIDTH = 320
const row = ref<HTMLElement>()
const compact = useNarrow(row, COMPACT_BELOW)
const toolsBtn = ref<HTMLElement>()
const toolsOpen = ref(false)
watch(compact, (c) => !c && (toolsOpen.value = false))
/** The AI the messages go to (the compact button is lit by it). */
const addressee = computed(() => addresseeIn(pickedIn(props.room), agents.value))
const tools = computed(() => ({ room: props.room, agents: agents.value, me: me.value, canHarness: canHarness.value, sending: sending.value, recording: voice.recording.value }))

const placeholder = computed(() => (harnessOn.value ? 'Цель работы · ИИ составит план и будет работать до результата' : !chatOnline.value && !chat.isHeld(props.room) ? 'Нет связи с сервером — ИИ ответит, людям уйдёт, когда появится связь' : chatPrefs.value.sendKey === 'enter' ? 'Сообщение · Enter — отправить' : 'Сообщение · Ctrl+Enter — отправить'))
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6">
    <!-- the message answered -->
    <div v-if="reply" class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:py-4 tw:pr-4 tw:pl-10 tw:rounded-[14px] tw:bg-accent/10">
      <Icon name="reply" :size="14" class="tw:flex-none tw:text-accent-fg" />
      <span class="tw:flex tw:flex-col tw:min-w-0 tw:flex-1 tw:pl-8 tw:border-l-2 tw:border-l-accent">
        <b class="tw:text-accent-fg tw:text-[12px] tw:truncate">{{ reply.author }}</b>
        <span class="tw:text-muted tw:text-[12px] tw:truncate">{{ reply.text || 'сообщение' }}</span>
      </span>
      <button class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Не отвечать" @click="reply = undefined"><Icon name="x" :size="12" /></button>
    </div>
    <!-- «@»: members, notes, pinned folders — a menu over the input (the input keeps the typing and the keys) -->
    <Popover v-model:open="mentionOpen" :anchor="input" :width="(el) => Math.min(el.offsetWidth, 360)" align-left :esc="false" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:overflow-y-auto" @mousedown.prevent>
      <button
        v-for="(d, k) in mention.options.value"
        :key="`${d.kind}:${d.id}`"
        class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-28 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-[12.5px] tw:hover:bg-hover tw:[&.on]:bg-accent/15"
        :class="{ on: k === mention.pick.value }"
        @click="mention.choose(d)"
      >
        <Icon :name="MENTION_ICONS[d.kind]" :size="13" class="tw:flex-none tw:text-muted" />
        <span class="tw:flex-none tw:max-w-[60%] tw:truncate">{{ d.label }}</span>
        <span v-if="d.hint" class="tw:min-w-0 tw:truncate tw:text-dim tw:text-[11px]">{{ d.hint }}</span>
      </button>
    </Popover>
    <!-- what goes with the message: pictures as pictures, files and notes / folders by name -->
    <div v-if="drafts.length" class="tw:flex tw:flex-wrap tw:gap-6">
      <span v-for="(d, k) in drafts" :key="k" class="tw:relative tw:inline-flex tw:items-center tw:gap-6 tw:h-56 tw:max-w-220 tw:border tw:border-border-2 tw:rounded-[12px] tw:bg-bg/60 tw:overflow-hidden" :class="draftPicture(d) ? 'tw:p-0' : 'tw:pl-10 tw:pr-24'" :title="d.kind === 'notes' ? `${d.rel}${d.withRuns ? ' · с результатами запусков' : ''}` : undefined">
        <img v-if="draftPicture(d)" :src="draftPicture(d)" alt="" class="tw:block tw:h-full tw:w-auto tw:max-w-220 tw:object-cover" />
        <template v-else><Icon :name="draftIcon(d)" :size="16" class="tw:flex-none tw:text-muted" /><span class="tw:min-w-0 tw:truncate tw:text-[12px]">{{ draftName(d) }}</span></template>
        <button class="tw:absolute tw:top-2 tw:right-2 tw:inline-flex tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-full tw:bg-pop tw:text-muted tw:hover:text-text" title="Убрать" :disabled="sending" @click="removeDraft(d)"><Icon name="x" :size="11" /></button>
      </span>
    </div>
    <span v-if="sendError || refused || voice.error.value" class="tw:text-down-fg tw:text-[12px]">{{ sendError || refused || voice.error.value }}</span>
    <div ref="row" class="tw:flex tw:items-end tw:gap-6">
      <!-- the buttons beside the input: in the row — or, the chat narrow, in one button's menu (the input keeps its room) -->
      <ChatComposerTools v-if="!compact" v-model:harness-on="harnessOn" v-bind="tools" @files="addDrafts" @notes="addNotes" />
      <template v-else>
        <span ref="toolsBtn" class="tw:inline-flex tw:flex-none">
          <button
            class="tw:inline-flex tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg"
            :class="{ on: toolsOpen || harnessOn || !!addressee }"
            :title="`Приложить, режим harness, кому из ИИ${harnessOn ? ' · harness включён' : addressee ? ` · сообщения идут «${addressee.name}»` : ''}`"
            @click="toolsOpen = !toolsOpen"
          >
            <Icon name="plus" :size="16" />
          </button>
        </span>
        <!-- opens to the right of its button (it stands at the row's left); too narrow a panel — its buttons wrap inside -->
        <Popover v-model:open="toolsOpen" :anchor="toolsBtn" :width="TOOLS_WIDTH" align-left class="tw:fixed tw:z-5000 tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:p-6 tw:border tw:border-border-2 tw:rounded-[22px] tw:bg-pop tw:shadow-pop">
          <ChatComposerTools v-model:harness-on="harnessOn" v-bind="tools" @files="(f) => ((toolsOpen = false), addDrafts(f))" @notes="(r, w, d) => ((toolsOpen = false), addNotes(r, w, d))" />
        </Popover>
      </template>

      <!-- recording: its time and level instead of the input -->
      <div v-if="voice.recording.value" class="tw:flex tw:flex-1 tw:items-center tw:gap-10 tw:min-w-0 tw:h-36 tw:px-14 tw:rounded-[18px] tw:bg-panel-3">
        <span class="tw:w-10 tw:h-10 tw:flex-none tw:rounded-full tw:bg-down tw:animate-pulse"></span>
        <span class="tw:font-data tw:text-[13px] tw:text-text">{{ clockSec(voice.sec.value) }}</span>
        <span class="tw:flex-1 tw:h-4 tw:rounded-full tw:bg-text/10 tw:overflow-hidden"><span class="tw:block tw:h-full tw:bg-accent tw:transition-[width]" :style="{ width: `${Math.round(voice.level.value * 100)}%` }"></span></span>
        <button class="tw:h-26 tw:py-0 tw:px-10 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:text-[12px] tw:hover:bg-hover tw:hover:text-text" title="Не отправлять (Esc)" @click="voice.cancel">Отмена</button>
      </div>
      <textarea
        v-else
        ref="input"
        v-model="text"
        class="tw:flex-1 tw:min-w-0 tw:min-h-36 tw:max-h-160 tw:py-8 tw:px-14 tw:rounded-[18px] tw:resize-none tw:text-[13px] tw:leading-[1.4] tw:field-sizing-content"
        rows="1"
        :placeholder="placeholder"
        @keydown.stop="onKey"
        @paste="onPaste"
        @input="(mention.track(), text.trim() && chat.tellTyping(room))"
        @click="mention.track"
        @keyup="mention.track"
      ></textarea>
      <button v-if="voice.recording.value" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-accent tw:text-on-accent-btn tw:hover:brightness-110" title="Отправить голосовое" @click="voice.finish"><Icon name="send" :size="15" /></button>
      <button
        v-else-if="onlyMentions && canVoice"
        class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text"
        title="Записать голосовое"
        :disabled="sending"
        @click="voice.start"
      >
        <Icon name="mic" :size="16" />
      </button>
      <button v-else class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-accent tw:text-on-accent-btn tw:hover:enabled:brightness-110 tw:disabled:opacity-50" :title="sending ? 'Отправляется…' : 'Отправить'" :disabled="sending || empty" @click="submit"><Icon name="send" :size="15" /></button>
    </div>
  </div>
</template>
