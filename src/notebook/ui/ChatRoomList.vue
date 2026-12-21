<script setup lang="ts">
/**
 * A list of chats (the notes' side, the agent panel): searched, newest first, the unread counted; as the feed
 * (conversations with their branches and forks under them, the shared notes' chats, the comments) or flat. A click
 * picks a chat; a double click opens it where it lives. The right click / the row's icons — show, open, fork, delete.
 */
import { computed, ref, watch } from 'vue'
import { parseChatLink } from '@shared/notebook/links'
import { copyChatLink } from '@renderer/lib/chatLinks'
import { authorName, attachWord, chatMadeOn, feedParts, feedSections, isComment, unreadOf, type ChatRoom, type FeedRow, type FeedRowKind } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { atPoint, openWhile } from '@renderer/lib/usePopover'
import { chatMe, chatOnline, roomOf } from '@renderer/lib/chat'
import { useDraft } from '@renderer/lib/drafts'
import { homeless } from '@nb/workspace/treeFacts'
import type { ChatRoomActions } from '@nb/workspace/chatRoomActions'
import { STATUS_RANK, type ChatStatus } from '@shared/agent/chatStatus'
import { chatGroups, forkTree, inPanelOrder } from '@shared/agent/ownChats'
import { titleEmoji } from '@shared/agent/chatEmoji'
import ForkLines from './ForkLines.vue'
import { FORK_LEVEL, FORK_PAD } from './forkLines'
import { chatStatus } from '@renderer/lib/agent/chatStatus'
import { workingIn } from '@renderer/lib/agentTurns'
import { agentStatusText } from '@shared/agent/steer'
import { isPinned, pinnedChats, setPinned } from '@renderer/lib/ownChats'

const props = withDefaults(
  defineProps<{
    rooms: readonly ChatRoom[]
    /** The chats marked as picked (looked at, opened). */
    picked: readonly string[]
    acts: ChatRoomActions
    /** Where the search is kept. */
    draftKey: string
    /** As the feed (sections, branches, forks) — else flat. */
    sections?: boolean
    /** A chat in no note is marked (and offered a note): the notes' feed; one's own chats are in none by design. */
    notes?: boolean
    /** Said when there are no chats. */
    empty?: string
    /** Flat: the chats grouped under heads by this (a project's folder; '' — the group with no head, last). */
    groupOf?: (r: ChatRoom) => string
  }>(),
  { sections: true, notes: true, empty: 'Чатов пока нет' },
)
const emit = defineEmits<{ pick: [room: ChatRoom] }>()

const q = useDraft(props.draftKey)
// (a chat's link pasted into the search: that chat opened — none such here, said so)
const linked = computed(() => parseChatLink(q.value.replace(/^\[[^\]]*\]\(|\)$/g, '')))
const linkedRoom = computed(() => (linked.value ? (props.rooms.find((r) => r.id === linked.value) ?? roomOf(linked.value)) : undefined))
watch(linkedRoom, (r) => {
  if (!r) return
  q.value = ''
  emit('pick', r)
})
const matches = (r: ChatRoom) => {
  if (linked.value) return false
  const w = q.value.trim().toLowerCase()
  return !w || `${r.title} ${r.members.map((m) => m.name).join(' ')} ${r.last?.text ?? ''}`.toLowerCase().includes(w)
}
/** Each listed chat's status now (waiting for the person, an agent at work…). */
const statuses = computed(() => new Map(props.rooms.map((r) => [r.id, chatStatus(r)])))
const statusOf = (r: ChatRoom): ChatStatus => statuses.value.get(r.id) ?? 'idle'
/** A row: as the feed has it, or in the forks' tree (its lines drawn). */
type ListRow = FeedRow & { tree?: { last: boolean; rails: boolean[]; kids: boolean } }
const parts = computed((): Array<{ head: string; rows: ListRow[] }> => {
  const list = props.rooms.filter(matches)
  if (props.sections) return feedParts(feedSections(list))
  // (flat: the chats needing the person and the ones at work on top, then the pinned; a fork under its chat)
  const rows = inPanelOrder(list, (r) => STATUS_RANK[statusOf(r)], pinnedChats.value)
  const groups = props.groupOf ? chatGroups(rows, props.groupOf, 'Без папки') : [{ head: '', rows }]
  return groups.map((g) => ({
    head: g.head,
    rows: forkTree(g.rows, (r) => r.id, (r) => r.forkOf).map((t) => ({ room: t.row, kind: (t.depth ? 'fork' : 'main') as FeedRowKind, depth: t.depth, tree: { last: t.last, rails: t.rails, kids: t.kids } })),
  }))
})
/** A row's left padding: the tree's step, or the feed's. */
const padOf = (row: ListRow) => FORK_PAD + row.depth * (row.tree ? FORK_LEVEL : 14)
/** How a row shows its status (the unread are counted on the right instead; nothing going on — nothing shown). */
const STATUS_LOOK: Record<ChatStatus, { icon?: string; cls: string; title: string }> = {
  waiting: { icon: 'alertTriangle', cls: 'tw:text-warn-fg', title: 'Ждёт вас: подтверждение шага ИИ, план или вопрос' },
  working: { cls: '', title: 'ИИ работает' },
  unread: { cls: '', title: '' },
  idle: { cls: '', title: '' },
}
/** «Today» for the chats' dates: taken anew as the rooms change (a day passing with the list open — at the next one). */
const today = computed(() => {
  void props.rooms
  return new Date()
})
/** A row's second line: what its agent does now while it works, else the last message. */
const snippet = (r: ChatRoom) => {
  const w = workingIn(r.id)
  return w ? agentStatusText(w) : lastLine(r)
}
const lastLine = (r: ChatRoom) => (r.last ? `${r.last.author.id === chatMe.value && !r.last.agent ? 'Вы' : authorName(r.last)}: ${r.last.text || (r.last.attach ? attachWord(r.last.attach) : '')}` : 'Нет сообщений')
/** How a row is marked by what it is. */
const MARKS: Record<FeedRowKind, { icon?: string; title: string }> = {
  main: { title: '' },
  branch: { icon: 'branch', title: 'Ветка разговора' },
  fork: { icon: 'fork', title: 'Форк — копия чата, пошедшая своим путём' },
}
const lost = (r: ChatRoom) => props.notes && homeless(r)
const tip = (r: ChatRoom) => (lost(r) ? 'Не вставлен ни в одну заметку · щелчок — показать' : `Щелчок — показать · двойной — ${isComment(r) ? 'открыть комментарий' : 'открыть заметку с этим чатом'}`)
const isPicked = (r: ChatRoom) => props.picked.includes(r.id)

// ---------- the right click ----------
const menu = ref<{ x: number; y: number; r: ChatRoom }>()
const menuOpen = openWhile(menu)
function openMenu(e: MouseEvent, r: ChatRoom): void {
  menu.value = { x: e.clientX, y: e.clientY, r }
}
function run(fn: (r: ChatRoom) => unknown): void {
  const r = menu.value?.r
  menu.value = undefined
  if (r) void fn(r)
}
const item = 'tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-10 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:bg-accent/20'
</script>

<template>
  <div class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-30 tw:mx-8 tw:mb-4 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field">
      <Icon name="search" :size="12" class="tw:flex-none tw:text-muted" />
      <input v-model="q" class="tw:flex-1 tw:min-w-0 tw:h-full tw:p-0 tw:border-0 tw:bg-transparent tw:text-[12.5px] tw:outline-none" placeholder="Поиск по чатам или ссылка на чат" spellcheck="false" />
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:px-6 tw:pb-12">
      <p v-if="!chatOnline && !rooms.length && notes" class="tw:m-8 tw:text-muted tw:text-[12px]">Сервер не подключён — Настройки → Сервер и чат</p>
      <template v-for="part in parts" :key="part.head">
        <div v-if="part.head && part.rows.length" class="tw:px-6 tw:pt-8 tw:pb-2 tw:text-muted tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em] tw:whitespace-nowrap">{{ part.head }}</div>
        <div
          v-for="row in part.rows"
          :key="row.room.id"
          class="tw:group tw:relative tw:flex tw:flex-col tw:items-stretch tw:gap-1 tw:w-full tw:py-5 tw:pr-6 tw:rounded-r2 tw:cursor-pointer tw:hover:bg-white/5 tw:[&.on]:bg-accent/16"
          :class="{ on: isPicked(row.room) }"
          :style="{ paddingLeft: `${padOf(row)}px` }"
          :title="tip(row.room)"
          @click="$event.detail < 2 && emit('pick', row.room)"
          @dblclick="acts.open(row.room)"
          @contextmenu.prevent="openMenu($event, row.room)"
        >
          <ForkLines v-if="row.tree" :depth="row.depth" v-bind="row.tree" />
          <span class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
          <!-- the chat's icon: its emoji, else what it is; its agent at work — a light on the corner -->
          <span class="tw:relative tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:rounded-r2 tw:border tw:border-border-2 tw:bg-panel tw:text-muted" :class="{ 'tw:border-accent/60': isPicked(row.room) }">
            <span v-if="titleEmoji(row.room.title).emoji" class="tw:font-emoji tw:text-[13px] tw:leading-none">{{ titleEmoji(row.room.title).emoji }}</span>
            <Icon v-else :name="MARKS[row.kind].icon ?? (isComment(row.room) ? 'quote' : 'chat')" :size="12" />
            <span v-if="statusOf(row.room) === 'working'" class="tw:absolute tw:-right-3 tw:-bottom-3 tw:w-8 tw:h-8 tw:rounded-full tw:border-2 tw:border-panel tw:bg-accent tw:animate-pulse" title="ИИ работает"></span>
          </span>
          <span class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-1">
          <span class="tw:flex tw:items-center tw:gap-5 tw:min-w-0">
            <Icon v-if="STATUS_LOOK[statusOf(row.room)].icon" :name="STATUS_LOOK[statusOf(row.room)].icon!" :size="12" class="tw:flex-none" :class="STATUS_LOOK[statusOf(row.room)].cls" :title="STATUS_LOOK[statusOf(row.room)].title" />
            <Icon v-if="isPinned(row.room.id)" name="pin" :size="10" class="tw:flex-none tw:text-muted" title="Закреплён" />
            <Icon v-if="MARKS[row.kind].icon && titleEmoji(row.room.title).emoji && !row.tree" :name="MARKS[row.kind].icon!" :size="11" class="tw:flex-none tw:text-muted" :title="MARKS[row.kind].title" />
            <b class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px] tw:font-medium" :class="{ 'tw:italic': isComment(row.room) }">{{ titleEmoji(row.room.title).text }}</b>
            <Icon v-if="lost(row.room)" name="alertTriangle" :size="11" class="tw:flex-none tw:text-warn-fg" />
            <b v-if="unreadOf(row.room)" class="tw:flex-none tw:min-w-16 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-accent tw:text-white tw:text-[10.5px] tw:leading-16 tw:text-center">{{ unreadOf(row.room) }}</b>
            <button v-if="!isComment(row.room) && !row.room.space" type="button" class="tw:invisible tw:group-hover:visible tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-16 tw:-my-2 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-down-fg" :title="row.room.members.length > 1 ? 'Выйти из чата' : 'Удалить чат'" @click.stop="acts.remove(row.room)"><Icon name="trash" :size="12" /></button>
          </span>
          <span class="tw:flex tw:items-baseline tw:gap-6 tw:min-w-0 tw:text-muted tw:text-[11.5px]">
            <span class="tw:flex-1 tw:min-w-0 tw:truncate" :class="{ 'tw:text-accent-fg': statusOf(row.room) === 'working' }">{{ snippet(row.room) }}</span>
            <!-- when the chat was made -->
            <span v-if="row.room.createdAt" class="tw:flex-none tw:text-[10.5px] tw:tabular-nums" :title="`Создан ${chatMadeOn(row.room.createdAt, today).full}`">{{ chatMadeOn(row.room.createdAt, today).short }}</span>
          </span>
          </span>
          </span>
        </div>
      </template>
      <p v-if="linked && !linkedRoom" class="tw:m-8 tw:text-muted tw:text-[12px]">Чата по этой ссылке нет среди ваших: вы не в нём или он удалён</p>
      <p v-if="(chatOnline || !notes) && !rooms.length" class="tw:m-8 tw:text-muted tw:text-[12px]">{{ empty }}</p>
    </div>
    <Popover v-model:open="menuOpen" :anchor="menu" :place="atPoint" class="tw:fixed tw:z-5000 tw:min-w-200 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
      <template v-if="menu">
        <button :class="item" @click="run((r) => emit('pick', r))"><Icon name="eye" :size="13" />{{ isPicked(menu.r) ? 'Скрыть' : 'Показать' }}</button>
        <button :class="item" title="Ссылка откроет чат у тех, кто в нём; путей компьютера в ней нет" @click="run(copyChatLink)"><Icon name="link" :size="13" />Копировать ссылку</button>
        <button :class="item" @click="run((r) => setPinned(r.id, !isPinned(r.id)))"><Icon name="pin" :size="13" />{{ isPinned(menu.r.id) ? 'Открепить' : 'Закрепить наверху' }}</button>
        <button v-if="isComment(menu.r) || !homeless(menu.r)" :class="item" @click="run(acts.open)"><Icon name="note" :size="13" />{{ isComment(menu.r) ? 'Открыть комментарий' : 'Открыть в заметке' }}</button>
        <button v-else-if="notes" :class="item" :title="`Новая заметка ${acts.where()} с этим чатом`" @click="run(acts.makeNote)"><Icon name="filePlus" :size="13" />Создать заметку</button>
        <template v-if="!isComment(menu.r) && !menu.r.space">
          <button :class="item" title="Новый чат с этой историей — пойдёт своим путём" @click="run(acts.fork)"><Icon name="fork" :size="13" />Создать форк</button>
          <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
          <button :class="item" class="tw:text-down-fg" @click="run(acts.remove)"><Icon name="trash" :size="13" />{{ menu.r.members.length > 1 ? 'Выйти из чата' : 'Удалить' }}</button>
        </template>
      </template>
    </Popover>
  </div>
</template>
