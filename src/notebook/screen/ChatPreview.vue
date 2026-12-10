<script setup lang="ts">
/**
 * A chat over the notes, slid out from the notes side (a chat picked in the chats' side): read it, write in it while
 * working in the note behind — it stays (focus elsewhere, Esc there) until ✕ or the same chat clicked again. Its
 * height is dragged by its bottom edge and kept. One in no note yet — a note made for it from here, a fork, deleted.
 */
import { computed, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import { chatRooms } from '@renderer/lib/chat'
import { readStored, writeStored } from '@renderer/lib/storedRef'
import { homeless } from '@nb/workspace/treeFacts'
import { chatMd } from '@nb/blocks/chat/model'
import BlockChat from '@nb/blocks/chat/BlockChat.vue'
import { chatPreview, useChatRoomActions } from './useChatRoomActions'

const acts = useChatRoomActions()
const room = computed(() => chatRooms.value.find((r) => r.id === chatPreview.value))
// (the same block's text as long as the chat is the same: the block is not made again on a rename)
const src = computed(() => (room.value ? chatMd(room.value.id, room.value.title) : ''))
const close = () => (chatPreview.value = '')

// ---------- its size: the bottom edge — the height, the right one — the width; kept on this computer ----------
/** Below the panes' tab bar and the note's components bar (they stay in sight). */
const TOP = 78
/** Kept clear of the panes' edges. */
const GAP = 8
/** Each side of it: how big at least, where it is kept, the panes' room it may take (px). */
const SIDES = {
  height: { min: 220, initial: 520, key: 'qa.nb.chatPreview.height', axis: 'clientY', room: (p: HTMLElement) => p.clientHeight - TOP - GAP },
  width: { min: 320, initial: 460, key: 'qa.nb.chatPreview.width', axis: 'clientX', room: (p: HTMLElement) => p.clientWidth - 2 * GAP },
} as const
type Side = keyof typeof SIDES
const keptSize = (s: Side) => readStored(SIDES[s].key, SIDES[s].initial, (v): v is number => typeof v === 'number' && v >= SIDES[s].min)
const size = ref<Record<Side, number>>({ height: keptSize('height'), width: keptSize('width') })
const panel = ref<HTMLElement>()
/** One edge dragged: the size follows (never past the room the panes have), kept when let go. */
function onGrip(e: PointerEvent, side: Side): void {
  if (e.button !== 0) return
  const el = e.currentTarget as HTMLElement
  const { min, key, axis, room } = SIDES[side]
  const max = panel.value?.parentElement ? room(panel.value.parentElement) : Infinity
  el.setPointerCapture(e.pointerId)
  const at0 = e[axis]
  const s0 = Math.min(size.value[side], max)
  const move = (m: PointerEvent) => (size.value[side] = Math.round(Math.max(min, Math.min(max, s0 + m[axis] - at0))))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    writeStored(key, size.value[side])
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
const btn = 'tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:py-0 tw:px-9 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text'
const iconBtn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div
    v-if="room"
    ref="panel"
    class="tw:absolute tw:left-0 tw:top-78 tw:z-6 tw:flex tw:flex-col tw:max-w-[calc(100%-16px)] tw:max-h-[calc(100%-86px)] tw:min-w-0 tw:border tw:border-l-0 tw:border-border-2 tw:rounded-r-[12px] tw:bg-bg tw:[box-shadow:var(--shadow-menu)] tw:animate-[ChatPreview-slide_0.16s_ease-out]"
    :style="{ width: `${size.width}px`, height: `${size.height}px` }"
  >
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-38 tw:px-10 tw:border-b tw:border-border tw:whitespace-nowrap">
      <Icon name="chat" :size="14" class="tw:flex-none tw:text-muted" />
      <b class="tw:min-w-0 tw:truncate tw:text-text tw:text-[13px] tw:font-semibold">{{ room.title }}</b>
      <span v-if="room.forkOf" class="tw:flex-none tw:text-muted tw:text-[11.5px]">форк</span>
      <span v-if="homeless(room)" class="tw:flex-none tw:py-1 tw:px-7 tw:rounded-[10px] tw:bg-warn/15 tw:text-warn-fg tw:text-[11px]">не в заметке</span>
      <span class="tw:flex-1"></span>
      <button v-if="homeless(room)" :class="btn" :title="`Новая заметка ${acts.where()} с этим чатом`" @click="acts.makeNote(room)"><Icon name="filePlus" :size="13" />Создать заметку</button>
      <button v-else :class="iconBtn" title="Открыть в заметке" @click="acts.open(room)"><Icon name="note" :size="14" /></button>
      <button :class="iconBtn" title="Форк: новый чат с этой историей — пойдёт своим путём" @click="acts.fork(room)"><Icon name="fork" :size="14" /></button>
      <button :class="iconBtn" class="tw:hover:text-down-fg" :title="room.members.length > 1 ? 'Выйти из чата' : 'Удалить чат'" @click="acts.remove(room)"><Icon name="trash" :size="14" /></button>
      <button :class="iconBtn" title="Закрыть" @click="close"><Icon name="x" :size="14" /></button>
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:p-8">
      <BlockChat :key="room.id" :src="src" fill />
    </div>
    <div class="tw:group/grip tw:flex tw:flex-none tw:items-center tw:justify-center tw:h-8 tw:cursor-ns-resize tw:select-none tw:touch-none" title="Потяните — выше или ниже" @pointerdown.prevent="onGrip($event, 'height')">
      <span class="tw:w-36 tw:h-3 tw:rounded-[2px] tw:bg-border-2 tw:group-hover/grip:bg-accent"></span>
    </div>
    <div class="tw:group/wgrip tw:absolute tw:top-0 tw:bottom-0 tw:-right-3 tw:flex tw:items-center tw:justify-center tw:w-7 tw:cursor-ew-resize tw:select-none tw:touch-none" title="Потяните — шире или уже" @pointerdown.prevent="onGrip($event, 'width')">
      <span class="tw:w-3 tw:h-36 tw:rounded-[2px] tw:bg-border-2 tw:opacity-0 tw:group-hover/wgrip:opacity-100 tw:group-hover/wgrip:bg-accent"></span>
    </div>
  </div>
</template>
