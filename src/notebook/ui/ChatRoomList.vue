<script setup lang="ts">
/**
 * A list of chats (the notes' side, the agent panel): searched, the unread counted; as the feed (conversations with
 * their branches and forks under them, the shared notes' chats, the comments) or flat — the latest updated first (the
 * pinned on top), under the caller's heads, branches and forks under their chat. A click picks a chat; a double click
 * opens it where it lives. The right click / the row's icons — show, open, fork, delete.
 */
import { computed, ref, watch } from 'vue'
import { parseChatLink } from '@shared/notebook/links'
import { copyChatLink } from '@renderer/lib/chatLinks'
import { feedParts, feedSections, isComment, type ChatRoom, type FeedRow, type FeedRowKind } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { atPoint, openWhile } from '@renderer/lib/usePopover'
import { chatOnline, roomOf } from '@renderer/lib/chat'
import { useDraft } from '@renderer/lib/drafts'
import { homeless } from '@nb/workspace/treeFacts'
import type { ChatRoomActions } from '@nb/workspace/chatRoomActions'
import type { ChatStatus } from '@shared/agent/chatStatus'
import { chatGroups, forkTree } from '@shared/agent/ownChats'
import { sortChats, type PanelSort, type RowBadge } from '@shared/agent/panelList'
import ForkLines from './ForkLines.vue'
import ChatRoomRow from './ChatRoomRow.vue'
import { FORK_LEVEL, FORK_PAD } from './forkLines'
import { chatStatus } from '@renderer/lib/agent/chatStatus'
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
    /** The head of the chats with no group. */
    noneHead?: string
    /** Flat: the heads in a fixed order (the days), else as their first chats come. */
    groupOrder?: readonly string[]
    /** Flat: how the chats are ordered (the pinned on top always). */
    sort?: PanelSort
    /** What a chat is bound to, shown on its row (its notes, its folders). */
    badgesOf?: (r: ChatRoom) => RowBadge[]
    /** A chat marked as lost (in no note while it should be in one); none — the notes' rule (`notes`). */
    lostOf?: (r: ChatRoom) => boolean
  }>(),
  { sections: true, notes: true, empty: 'Чатов пока нет', noneHead: 'Без папки', sort: 'updated' },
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
  // (flat: the pinned on top, then by the sort; a branch or a fork under its chat)
  const rows = sortChats(list, pinnedChats.value, props.sort)
  const groups = props.groupOf ? chatGroups(rows, props.groupOf, props.noneHead, props.groupOrder) : [{ head: '', rows }]
  const kindOf = (r: ChatRoom, depth: number): FeedRowKind => (!depth ? 'main' : r.parent ? 'branch' : 'fork')
  return groups.map((g) => ({
    head: g.head,
    rows: forkTree(g.rows, (r) => r.id, (r) => r.parent ?? r.forkOf).map((t) => ({ room: t.row, kind: kindOf(t.row, t.depth), depth: t.depth, tree: { last: t.last, rails: t.rails, kids: t.kids } })),
  }))
})
/** A row's left padding: the tree's step, or the feed's. */
const padOf = (row: ListRow) => FORK_PAD + row.depth * (row.tree ? FORK_LEVEL : 14)
/** «Today» for the chats' dates: taken anew as the rooms change (a day passing with the list open — at the next one). */
const today = computed(() => {
  void props.rooms
  return new Date()
})
const lost = (r: ChatRoom) => (props.lostOf ? props.lostOf(r) : props.notes && homeless(r))
const badges = (r: ChatRoom) => props.badgesOf?.(r) ?? []
const tip = (r: ChatRoom) => {
  if (lost(r)) return 'Не вставлен ни в одну заметку · щелчок — показать'
  // (a chat of one's own lives in no note: a click opens it)
  if (!isComment(r) && homeless(r)) return 'Щелчок — открыть'
  return `Щелчок — показать · двойной — ${isComment(r) ? 'открыть комментарий' : 'открыть заметку с этим чатом'}`
}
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
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-30 tw:mx-8 tw:mt-8 tw:mb-4 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field">
      <Icon name="search" :size="12" class="tw:flex-none tw:text-muted" />
      <input v-model="q" class="tw:flex-1 tw:min-w-0 tw:h-full tw:p-0 tw:border-0 tw:bg-transparent tw:text-[12.5px] tw:outline-none" placeholder="Поиск по чатам или ссылка на чат" spellcheck="false" />
      <slot name="tools" />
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
          <ChatRoomRow :room="row.room" :kind="row.kind" :picked="isPicked(row.room)" :status="statusOf(row.room)" :lost="lost(row.room)" :badges="badges(row.room)" :today="today" @remove="acts.remove(row.room)" />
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
