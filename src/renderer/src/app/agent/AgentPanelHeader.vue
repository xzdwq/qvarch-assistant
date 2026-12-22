<script setup lang="ts">
/**
 * The agent panel's head, one line: «Чаты» over the list, a new chat of one's own (empty: the AI is picked in it, at
 * its input), where it is (docked or over the screen, on the left or the right — one button's menu), closed. A chat open — the way back to
 * the list, its title and what it belongs to: the chat it branched or forked from, its note, its folder of the
 * computer (the agent reads there; picked, changed, taken away here). Narrow — the words hide, the icons stay.
 */
import { computed } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import { chatOrigin } from '@shared/transport/chatFork'
import Icon from '@renderer/components/Icon.vue'
import { roomOf } from '@renderer/lib/chat'
import { newOwnChat, ownChatIds } from '@renderer/lib/ownChats'
import { isLocal } from '@renderer/lib/localChatRooms'
import { homeless } from '@nb/workspace/treeFacts'
import ChatPlaceButton from './ChatPlaceButton.vue'
import { useAgentPanel } from './agentPanelContext'
import { useFlash } from '@renderer/lib/useFlash'
import { copyChatLink } from '@renderer/lib/chatLinks'
import ChatDocChip from './ChatDocChip.vue'
import { homeOf } from '@renderer/lib/agent/roomDocs'
import { markRoomSection } from '@renderer/lib/agent/roomSections'
import ChatTitleEdit from './ChatTitleEdit.vue'
import SideMenuButton from '@renderer/components/SideMenuButton.vue'
import { AGENT_PANEL_MODES, AGENT_PANEL_MODE_LOOK } from '@shared/agent/panel'
import { PANEL_SIDE_LOOK, ROW_SIDES, sideOr, type PanelSide } from '@shared/panelSides'

const props = defineProps<{ room?: ChatRoom }>()
const emit = defineEmits<{ say: [text: string]; home: [room: ChatRoom] }>()
const p = useAgentPanel()

const say = (e: unknown) => emit('say', e instanceof Error ? e.message : String(e))
/** A new empty chat of one's own, opened (one's agents come into it by themselves; whom to write — picked in it). */
async function create(): Promise<void> {
  try {
    const id = await newOwnChat()
    markRoomSection(id)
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

// ---------- where the panel is: docked or over the screen, on the left or on the right (the common side button) ----------
const modeItems = computed(() => AGENT_PANEL_MODES.map((m) => ({ label: AGENT_PANEL_MODE_LOOK[m].label, icon: p.mode.value === m ? 'check' : AGENT_PANEL_MODE_LOOK[m].icon, run: () => (p.mode.value = m) })))
const placeTitle = computed(() => `Положение панели: ${AGENT_PANEL_MODE_LOOK[p.mode.value].label.toLowerCase()}, ${PANEL_SIDE_LOOK[p.side.value].label.toLowerCase()}`)
/** A side picked: the panel's sides are along the width only. */
const pickSide = (s: PanelSide) => (p.side.value = sideOr(ROW_SIDES, s, p.side.value))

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
      <!-- (a chat of a note not found in the notebook here — its note opened as the feed opens it) -->
      <button v-if="inNote && !homeOf(room.id)" :class="chip" title="Чат в заметке — открыть заметку" @click="emit('home', room)"><Icon name="note" :size="11" /></button>
      <ChatDocChip :room="room" :chip="chip" :item="item" @say="(t) => emit('say', t)" />
      <button :class="[btn, { on: linkCopied }]" :title="linkCopied ? 'Ссылка скопирована' : 'Копировать ссылку на чат — откроется у тех, кто в нём (путей компьютера в ней нет)'" @click="copyLink"><Icon :name="linkCopied ? 'check' : 'link'" :size="13" /></button>
      <ChatPlaceButton :room="room.id" :btn-class="chip" name-class="tw:@max-[360px]:hidden" @say="(t) => emit('say', t)" />
    </template>
    <template v-else>
      <span class="tw:flex-1 tw:min-w-0 tw:px-6 tw:text-text tw:text-[12.5px] tw:font-semibold tw:truncate" title="Все чаты: панели, из документов, общие, комментарии">Чаты</span>
    </template>
    <button :class="btn" title="Новый чат" @click="create"><Icon name="pencil" :size="14" /></button>
    <SideMenuButton :sides="ROW_SIDES" :side="p.side.value" :title="placeTitle" :before="modeItems" :width="210" @pick="pickSide" />
    <button :class="btn" title="Закрыть (Ctrl+J)" @click="p.open.value = false"><Icon name="x" :size="14" /></button>
  </div>
</template>
