<script setup lang="ts">
/**
 * The notes side as the chats: every conversation (its branches and forks under it), the shared notes' chats, the
 * comments — newest first, the unread counted. A click shows the chat over the notes (slid out from this side; the
 * same click again — put away); a double click opens it where it lives (its note at its block; a comment — its note
 * at its place). The right click / the row's icons — show it, open it, fork it, delete it.
 */
import { computed, ref } from 'vue'
import { authorName, attachWord, feedParts, feedSections, isComment, unreadOf, type ChatRoom, type FeedRowKind } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { atPoint, openWhile } from '@renderer/lib/usePopover'
import { chatMe, chatOnline, chatRooms, feedRoom } from '@renderer/lib/chat'
import { useDraft } from '@renderer/lib/drafts'
import { homeless } from '@nb/workspace/treeFacts'
import { chatPreview, useChatRoomActions } from './useChatRoomActions'

const acts = useChatRoomActions()
const q = useDraft('sidechats:search')
const matches = (r: ChatRoom) => {
  const w = q.value.trim().toLowerCase()
  return !w || `${r.title} ${r.members.map((m) => m.name).join(' ')} ${r.last?.text ?? ''}`.toLowerCase().includes(w)
}
const parts = computed(() => feedParts(feedSections(chatRooms.value.filter(matches))))
const snippet = (r: ChatRoom) => (r.last ? `${r.last.author.id === chatMe.value && !r.last.agent ? 'Вы' : authorName(r.last)}: ${r.last.text || (r.last.attach ? attachWord(r.last.attach) : '')}` : 'Нет сообщений')
/** How a row is marked by what it is. */
const MARKS: Record<FeedRowKind, { icon?: string; title: string }> = {
  main: { title: '' },
  branch: { icon: 'branch', title: 'Ветка разговора' },
  fork: { icon: 'fork', title: 'Форк — копия чата, пошедшая своим путём' },
}
const tip = (r: ChatRoom) => (homeless(r) ? 'Не вставлен ни в одну заметку · щелчок — показать поверх заметок' : `Щелчок — показать поверх заметок · двойной — ${isComment(r) ? 'открыть комментарий' : 'открыть заметку с этим чатом'}`)

// ---------- the right click ----------
const menu = ref<{ x: number; y: number; r: ChatRoom }>()
const menuOpen = openWhile(menu)
function openMenu(e: MouseEvent, r: ChatRoom): void {
  menu.value = { x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 200), r }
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
      <input v-model="q" class="tw:flex-1 tw:min-w-0 tw:h-full tw:p-0 tw:border-0 tw:bg-transparent tw:text-[12.5px] tw:outline-none" placeholder="Поиск по чатам" spellcheck="false" />
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:px-6 tw:pb-12">
      <p v-if="!chatOnline && !chatRooms.length" class="tw:m-8 tw:text-muted tw:text-[12px]">Сервер не подключён — Настройки → Сервер и чат</p>
      <template v-for="part in parts" :key="part.head">
        <div v-if="part.rows.length" class="tw:px-6 tw:pt-8 tw:pb-2 tw:text-muted tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em] tw:whitespace-nowrap">{{ part.head }}</div>
        <div
          v-for="row in part.rows"
          :key="row.room.id"
          class="tw:group tw:relative tw:flex tw:flex-col tw:items-stretch tw:gap-1 tw:w-full tw:py-5 tw:pr-6 tw:rounded-r2 tw:cursor-pointer tw:hover:bg-white/5 tw:[&.on]:bg-accent/16"
          :class="{ on: row.room.id === feedRoom || row.room.id === chatPreview }"
          :style="{ paddingLeft: `${6 + row.depth * 14}px` }"
          :title="tip(row.room)"
          @click="$event.detail < 2 && acts.togglePreview(row.room)"
          @dblclick="acts.open(row.room)"
          @contextmenu.prevent="openMenu($event, row.room)"
        >
          <span class="tw:flex tw:items-center tw:gap-5 tw:min-w-0">
            <Icon v-if="MARKS[row.kind].icon" :name="MARKS[row.kind].icon!" :size="11" class="tw:flex-none tw:text-muted" :title="MARKS[row.kind].title" />
            <b class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px] tw:font-medium" :class="{ 'tw:italic': isComment(row.room) }">{{ row.room.title }}</b>
            <Icon v-if="homeless(row.room)" name="alertTriangle" :size="11" class="tw:flex-none tw:text-warn-fg" />
            <b v-if="unreadOf(row.room)" class="tw:flex-none tw:min-w-16 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-accent tw:text-white tw:text-[10.5px] tw:leading-16 tw:text-center">{{ unreadOf(row.room) }}</b>
            <button v-if="!isComment(row.room) && !row.room.space" type="button" class="tw:invisible tw:group-hover:visible tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-16 tw:-my-2 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-down-fg" :title="row.room.members.length > 1 ? 'Выйти из чата' : 'Удалить чат'" @click.stop="acts.remove(row.room)"><Icon name="trash" :size="12" /></button>
          </span>
          <span class="tw:truncate tw:text-muted tw:text-[11.5px]">{{ snippet(row.room) }}</span>
        </div>
      </template>
      <p v-if="chatOnline && !chatRooms.length" class="tw:m-8 tw:text-muted tw:text-[12px]">Чатов пока нет — наберите «@чат» в любой заметке</p>
    </div>
    <Popover v-model:open="menuOpen" :anchor="menu" :place="atPoint" class="tw:fixed tw:z-5000 tw:min-w-200 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
      <template v-if="menu">
        <button :class="item" @click="run(acts.togglePreview)"><Icon name="eye" :size="13" />{{ menu.r.id === chatPreview ? 'Скрыть' : 'Показать поверх' }}</button>
        <button v-if="isComment(menu.r) || !homeless(menu.r)" :class="item" @click="run(acts.open)"><Icon name="note" :size="13" />{{ isComment(menu.r) ? 'Открыть комментарий' : 'Открыть в заметке' }}</button>
        <button v-else :class="item" :title="`Новая заметка ${acts.where()} с этим чатом`" @click="run(acts.makeNote)"><Icon name="filePlus" :size="13" />Создать заметку</button>
        <template v-if="!isComment(menu.r) && !menu.r.space">
          <button :class="item" title="Новый чат с этой историей — пойдёт своим путём" @click="run(acts.fork)"><Icon name="fork" :size="13" />Создать форк</button>
          <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
          <button :class="item" class="tw:text-down-fg" @click="run(acts.remove)"><Icon name="trash" :size="13" />{{ menu.r.members.length > 1 ? 'Выйти из чата' : 'Удалить' }}</button>
        </template>
      </template>
    </Popover>
  </div>
</template>
