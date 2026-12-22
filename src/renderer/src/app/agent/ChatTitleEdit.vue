<script setup lang="ts">
/**
 * The open chat's name in the panel's head: its icon (the emoji the title starts with — picked from the app's emoji
 * list, taken away) and its words, renamed in place (a click; Enter keeps, Esc leaves it as it was).
 */
import { computed, nextTick, ref } from 'vue'
import { isComment, type ChatRoom } from '@shared/transport/chat'
import { titleEmoji, withTitleEmoji } from '@shared/agent/chatEmoji'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import EmojiPick from '@renderer/components/EmojiPick.vue'
import { renameChat } from '@renderer/lib/chatActions'
import { chatStatus } from '@renderer/lib/agent/chatStatus'

const props = defineProps<{ room: ChatRoom }>()
const emit = defineEmits<{ say: [text: string] }>()

const parts = computed(() => titleEmoji(props.room.title))
/** Its AI at work: the icon framed green, pulsing — as its row in the list. */
const working = computed(() => chatStatus(props.room) === 'working')
/** A comment's chat is named by its note — not renamed here. */
const canRename = computed(() => !isComment(props.room))

async function rename(title: string): Promise<void> {
  const t = title.trim()
  if (!t || t === props.room.title) return
  try {
    await renameChat(props.room.id, t)
  } catch (e) {
    emit('say', e instanceof Error ? e.message : String(e))
  }
}

// ---------- the icon ----------
const iconBtn = ref<HTMLElement>()
const picking = ref(false)
function setEmoji(u: string): void {
  picking.value = false
  void rename(withTitleEmoji(props.room.title, u))
}

// ---------- the words ----------
const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()
async function edit(): Promise<void> {
  if (!canRename.value) return
  draft.value = parts.value.text
  editing.value = true
  await nextTick()
  input.value?.select()
}
function done(keep: boolean): void {
  if (!editing.value) return
  editing.value = false
  if (keep) void rename(withTitleEmoji(draft.value, parts.value.emoji))
}
</script>

<template>
  <span class="tw:flex-1 tw:min-w-0 tw:flex tw:items-center tw:gap-6">
    <button
      ref="iconBtn"
      type="button"
      class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-white/4 tw:text-muted tw:hover:border-accent/50 tw:hover:text-text tw:disabled:cursor-default tw:disabled:hover:border-border-2 tw:[&.work]:border-up tw:[&.work]:text-up-fg tw:[&.work]:animate-[ChatIcon-work_1.6s_ease-in-out_infinite]"
      :class="{ work: working }"
      :disabled="!canRename"
      :title="[working ? 'ИИ работает в этом чате' : '', canRename ? (parts.emoji ? 'Сменить значок чата' : 'Поставить значок чата — эмодзи') : ''].filter(Boolean).join(' · ')"
      @click="picking = !picking"
    >
      <span v-if="parts.emoji" class="tw:font-emoji tw:text-[14px] tw:leading-none">{{ parts.emoji }}</span>
      <Icon v-else name="smile" :size="13" />
    </button>
    <input
      v-if="editing"
      ref="input"
      v-model="draft"
      class="tw:flex-1 tw:min-w-0 tw:h-24 tw:px-6 tw:text-[13px] tw:font-semibold"
      spellcheck="false"
      maxlength="120"
      @keydown.enter.prevent="done(true)"
      @keydown.esc.stop.prevent="done(false)"
      @blur="done(true)"
    />
    <b v-else class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text tw:text-[13px] tw:font-semibold tw:rounded-r2 tw:px-2" :class="{ 'tw:hover:bg-hover tw:cursor-text': canRename }" :title="canRename ? `${room.title} — щелчок, чтобы переименовать` : room.title" @click="edit">{{ parts.text }}</b>
    <Popover v-model:open="picking" :anchor="iconBtn" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-4" @pointerdown.stop>
      <EmojiPick @pick="setEmoji" />
      <button v-if="parts.emoji" type="button" class="tw:self-start tw:inline-flex tw:items-center tw:gap-6 tw:h-24 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-pop tw:text-muted tw:text-[12px] tw:hover:text-text" @click="setEmoji('')"><Icon name="x" :size="12" />Без значка</button>
    </Popover>
  </span>
</template>
