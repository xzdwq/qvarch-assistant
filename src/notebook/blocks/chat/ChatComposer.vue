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
import ChatAttachMenu from './ChatAttachMenu.vue'
import HarnessRoomSettings from './HarnessRoomSettings.vue'
import { useChatPort } from './chatPort'
import { draftIcon, draftName, draftPicture, useChatDrafts, type ChatDraft } from './useChatDrafts'
import { useMentionInput } from './useMentionInput'
import { useVoiceRecord } from './useVoiceRecord'
import ChatAddressees from './ChatAddressees.vue'
import { pickedIn } from './pickedAddressees'
import { addresseeIn, withAddressee } from '@shared/transport/chatAddressees'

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
const mention = useMentionInput(text, input, () => members.value, () => me.value)
// (the AI picked at the input: every message goes to it — its `@Имя` put in front when sent; an agent called in the text wins)
const roomAgents = computed(() => chat.roomOf(props.room)?.agents ?? [])
/** The agents one may call here: one's own, the others' ones open to all. */
const agents = computed(() => roomAgents.value.filter((a) => a.owner === me.value || a.open))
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
const { drafts, refused, add: addDrafts, addNotes, remove: removeDraft, onPaste, onDragOver, onDrop } = useChatDrafts()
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
    <!-- «@»: the members to mention -->
    <div v-if="mention.options.value.length" class="tw:flex tw:flex-wrap tw:gap-4">
      <button
        v-for="(d, k) in mention.options.value"
        :key="d.id"
        class="tw:inline-flex tw:items-center tw:h-24 tw:py-0 tw:px-10 tw:border tw:border-border-2 tw:rounded-full tw:bg-transparent tw:text-[12px] tw:[&.on]:border-accent tw:[&.on]:bg-accent/15"
        :class="{ on: k === mention.pick.value }"
        @mousedown.prevent
        @click="mention.choose(d)"
      >
        @{{ d.name }}
      </button>
    </div>
    <!-- what goes with the message: pictures as pictures, files and notes / folders by name -->
    <div v-if="drafts.length" class="tw:flex tw:flex-wrap tw:gap-6">
      <span v-for="(d, k) in drafts" :key="k" class="tw:relative tw:inline-flex tw:items-center tw:gap-6 tw:h-56 tw:max-w-220 tw:border tw:border-border-2 tw:rounded-[12px] tw:bg-bg/60 tw:overflow-hidden" :class="draftPicture(d) ? 'tw:p-0' : 'tw:pl-10 tw:pr-24'" :title="d.kind === 'notes' ? `${d.rel}${d.withRuns ? ' · с результатами запусков' : ''}` : undefined">
        <img v-if="draftPicture(d)" :src="draftPicture(d)" alt="" class="tw:block tw:h-full tw:w-auto tw:max-w-220 tw:object-cover" />
        <template v-else><Icon :name="draftIcon(d)" :size="16" class="tw:flex-none tw:text-muted" /><span class="tw:min-w-0 tw:truncate tw:text-[12px]">{{ draftName(d) }}</span></template>
        <button class="tw:absolute tw:top-2 tw:right-2 tw:inline-flex tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-full tw:bg-pop tw:text-muted tw:hover:text-text" title="Убрать" :disabled="sending" @click="removeDraft(d)"><Icon name="x" :size="11" /></button>
      </span>
    </div>
    <span v-if="sendError || refused || voice.error.value" class="tw:text-down-fg tw:text-[12px]">{{ sendError || refused || voice.error.value }}</span>
    <div class="tw:flex tw:items-end tw:gap-6">
      <ChatAttachMenu :disabled="sending || voice.recording.value" @files="addDrafts" @notes="addNotes" />
      <button
        v-if="canHarness && !voice.recording.value"
        class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg"
        :class="{ on: harnessOn }"
        :title="harnessOn ? 'Режим harness: сообщение — цель работы (выключить)' : 'Режим harness: ИИ составит план с критериями и будет работать по шагам, сам проверяя результат'"
        @click="harnessOn = !harnessOn"
      >
        <Icon name="repeat" :size="15" />
      </button>
      <!-- the work about to start: this chat's settings for it -->
      <HarnessRoomSettings v-if="harnessOn && canHarness && !voice.recording.value" :room="room" :size="15" />
      <!-- the AI every message goes to (not in the harness: its goal goes to one's own agent anyway) -->
      <ChatAddressees v-if="agents.length && !harnessOn" :room="room" :agents="agents" :me="me" :disabled="voice.recording.value" />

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
      <button v-if="voice.recording.value" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-accent tw:text-white tw:hover:brightness-110" title="Отправить голосовое" @click="voice.finish"><Icon name="send" :size="15" /></button>
      <button
        v-else-if="onlyMentions && canVoice"
        class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text"
        title="Записать голосовое"
        :disabled="sending"
        @click="voice.start"
      >
        <Icon name="mic" :size="16" />
      </button>
      <button v-else class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-accent tw:text-white tw:hover:enabled:brightness-110 tw:disabled:opacity-50" :title="sending ? 'Отправляется…' : 'Отправить'" :disabled="sending || empty" @click="submit"><Icon name="send" :size="15" /></button>
    </div>
  </div>
</template>
