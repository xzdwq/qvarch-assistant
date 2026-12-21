<script setup lang="ts">
/**
 * The agent panel's head, one line: the list shown (every chat / one's own), a new chat of one's own (empty: the AI
 * is picked in it, at its input), pinned on the left or shown over the screen, closed. A chat open — the way back to
 * the list, its title and what it belongs to: the chat it branched or forked from, its note, its folder of the
 * computer (the agent reads there; picked, changed, taken away here). Narrow — the words hide, the icons stay.
 */
import { computed, ref } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import { placeName } from '@shared/agent/places'
import { chatOrigin } from '@shared/transport/chatFork'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { roomOf } from '@renderer/lib/chat'
import { newOwnChat, ownChatIds } from '@renderer/lib/ownChats'
import { isLocal } from '@renderer/lib/localChatRooms'
import { placeOf, places, setRoomPlace } from '@renderer/lib/agent/places'
import { homeless } from '@nb/workspace/treeFacts'
import { useAgentPanel } from './agentPanelContext'
import { useFlash } from '@renderer/lib/useFlash'
import { copyChatLink } from '@renderer/lib/chatLinks'
import ChatDocChip from './ChatDocChip.vue'
import ChatTitleEdit from './ChatTitleEdit.vue'

const props = defineProps<{ room?: ChatRoom }>()
const emit = defineEmits<{ say: [text: string]; home: [room: ChatRoom] }>()
const p = useAgentPanel()

const TABS = [
  { id: 'own', icon: 'chat', label: 'Чаты', title: 'Чаты панели — вне документов' },
  { id: 'feed', icon: 'inbox', label: 'Лента', title: 'Все чаты: из документов, общие, комментарии' },
] as const satisfies ReadonlyArray<{ id: typeof p.tab.value; icon: string; label: string; title: string }>

const say = (e: unknown) => emit('say', e instanceof Error ? e.message : String(e))
/** A new empty chat of one's own, opened (one's agents come into it by themselves; whom to write — picked in it). */
async function create(): Promise<void> {
  try {
    const id = await newOwnChat()
    p.tab.value = 'own'
    p.show(id)
  } catch (e) {
    say(e)
  }
}

// ---------- what the open chat belongs to ----------
/** Its link copied (the button shows a check for a moment). */
const { shown: linkCopied, flash: flashLink } = useFlash<boolean>(1500)
const copyLink = () => props.room && void copyChatLink(props.room).then(() => flashLink(true))
/** The chat it came from: a branch's main conversation, a fork's original. */
const origin = computed(() => (props.room ? chatOrigin(props.room, (id) => roomOf(id)?.title) : undefined))
/** It lives in a note (a chat of one's own lives in none; a lost one — none to open). */
const inNote = computed(() => !!props.room && !isLocal(props.room.id) && !ownChatIds.value.has(props.room.id) && !homeless(props.room))
const place = computed(() => (props.room ? placeOf(props.room.id) : undefined))

const placeBtn = ref<HTMLElement>()
const placeMenu = ref(false)
function givePlace(path: string | undefined): void {
  placeMenu.value = false
  if (props.room) setRoomPlace(props.room.id, path)
}
async function pickPlace(): Promise<void> {
  placeMenu.value = false
  try {
    const path = await window.qa.placePick()
    if (path && props.room) setRoomPlace(props.room.id, path)
  } catch (e) {
    say(e)
  }
}

const btn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:gap-5 tw:h-26 tw:min-w-26 tw:px-5 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg'
const chip = 'tw:inline-flex tw:flex-none tw:items-center tw:gap-4 tw:max-w-140 tw:h-22 tw:px-6 tw:border tw:border-border-2 tw:rounded-full tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap tw:hover:text-text tw:hover:border-accent/50 tw:[&.on]:text-accent-fg tw:[&.on]:border-accent/50'
const item = 'tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-10 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:bg-accent/20'
</script>

<template>
  <div class="tw:@container tw:flex-none tw:flex tw:items-center tw:gap-4 tw:min-w-0 tw:h-38 tw:px-6 tw:border-b tw:border-border tw:whitespace-nowrap">
    <template v-if="room">
      <button :class="btn" title="К списку чатов" @click="p.room.value = undefined"><Icon name="chevronLeft" :size="15" /></button>
      <ChatTitleEdit :room="room" @say="(t) => emit('say', t)" />
      <button v-if="origin" :class="chip" :title="`${origin.what} от «${origin.title}» — открыть`" @click="p.show(origin.id)">
        <Icon :name="origin.kind" :size="11" /><span class="tw:min-w-0 tw:truncate tw:@max-[420px]:hidden">{{ origin.title }}</span>
      </button>
      <button v-if="inNote" :class="chip" title="Чат в заметке — открыть заметку" @click="emit('home', room)"><Icon name="note" :size="11" /></button>
      <ChatDocChip v-else :room="room" :chip="chip" :item="item" @say="(t) => emit('say', t)" />
      <button :class="[btn, { on: linkCopied }]" :title="linkCopied ? 'Ссылка скопирована' : 'Копировать ссылку на чат — откроется у тех, кто в нём (путей компьютера в ней нет)'" @click="copyLink"><Icon :name="linkCopied ? 'check' : 'link'" :size="13" /></button>
      <button ref="placeBtn" :class="[chip, { on: !!place }]" :title="place ? `Папка компьютера чата: ${place}\nИИ читает её файлы · щелчок — сменить` : 'Дать чату папку компьютера — ИИ будет читать её файлы'" @click="placeMenu = !placeMenu">
        <Icon :name="place ? 'folder' : 'folderPlus'" :size="11" /><span v-if="place" class="tw:min-w-0 tw:truncate tw:@max-[360px]:hidden">{{ placeName(place) }}</span>
      </button>
    </template>
    <template v-else>
      <button v-for="t in TABS" :key="t.id" :class="[btn, { on: p.tab.value === t.id }]" :title="t.title" @click="p.tab.value = t.id">
        <Icon :name="t.icon" :size="14" /><span class="tw:@max-[360px]:hidden">{{ t.label }}</span>
      </button>
      <span class="tw:flex-1"></span>
    </template>
    <button :class="btn" title="Новый чат" @click="create"><Icon name="pencil" :size="14" /></button>
    <button :class="[btn, { on: p.mode.value === 'docked' }]" :title="p.mode.value === 'docked' ? 'Открепить — показывать поверх экрана' : 'Закрепить слева'" @click="p.mode.value = p.mode.value === 'popup' ? 'docked' : 'popup'">
      <Icon name="pin" :size="14" :class="p.mode.value === 'docked' ? '' : 'tw:rotate-45'" />
    </button>
    <button :class="btn" title="Закрыть (Ctrl+J)" @click="p.open.value = false"><Icon name="x" :size="14" /></button>
    <Popover v-model:open="placeMenu" :anchor="placeBtn" class="tw:fixed tw:z-5000 tw:min-w-220 tw:max-w-360 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
      <button v-for="path in places" :key="path" :class="[item, { 'tw:text-accent-fg': path === place }]" :title="path" @click="givePlace(path)">
        <Icon :name="path === place ? 'check' : 'folder'" :size="13" /><span class="tw:min-w-0 tw:truncate">{{ placeName(path) }}</span>
      </button>
      <button :class="item" @click="pickPlace"><Icon name="folderPlus" :size="13" />Другая папка…</button>
      <template v-if="place">
        <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
        <button :class="item" @click="givePlace(undefined)"><Icon name="x" :size="13" />Без папки</button>
      </template>
    </Popover>
  </div>
</template>
