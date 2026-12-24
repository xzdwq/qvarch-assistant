<script setup lang="ts">
/**
 * A chat's row of a list: its icon (emoji, else what it is; its agent at work — a light), title, the unread, when it
 * was made (date and time; the row hovered — its delete instead); below — what it is bound to (notes, folders: one by
 * its name, several by their count) and what its agent does now, else the last message.
 */
import { computed } from 'vue'
import { authorName, attachWord, chatMadeOn, isComment, unreadOf, type ChatRoom, type FeedRowKind } from '@shared/transport/chat'
import { chatUpdatedAt, madeStamp, type RowBadge } from '@shared/agent/panelList'
import type { ChatStatus } from '@shared/agent/chatStatus'
import { titleEmoji } from '@shared/agent/chatEmoji'
import { agentStatusText } from '@shared/agent/steer'
import Icon from '@renderer/components/Icon.vue'
import { chatMe } from '@renderer/lib/chat'
import { workingIn } from '@renderer/lib/agentTurns'
import { isPinned } from '@renderer/lib/ownChats'

const props = defineProps<{ room: ChatRoom; kind: FeedRowKind; picked: boolean; status: ChatStatus; lost: boolean; badges: readonly RowBadge[]; today: Date }>()
const emit = defineEmits<{ remove: [] }>()

/** How a row is marked by what it is. */
const MARKS: Record<FeedRowKind, { icon?: string; title: string }> = {
  main: { title: '' },
  branch: { icon: 'branch', title: 'Ветка разговора' },
  fork: { icon: 'fork', title: 'Форк — копия чата, пошедшая своим путём' },
}
/** How a row shows its status (the unread are counted on the right instead; nothing going on — nothing shown). */
const STATUS_LOOK: Record<ChatStatus, { icon?: string; cls: string; title: string }> = {
  waiting: { icon: 'alertTriangle', cls: 'tw:text-warn-fg', title: 'Ждёт вас: подтверждение шага ИИ, план или вопрос' },
  working: { cls: '', title: 'ИИ работает' },
  unread: { cls: '', title: '' },
  idle: { cls: '', title: '' },
}
const look = computed(() => STATUS_LOOK[props.status])
const emoji = computed(() => titleEmoji(props.room.title))
const lastLine = (r: ChatRoom) => (r.last ? `${r.last.author.id === chatMe.value && !r.last.agent ? 'Вы' : authorName(r.last)}: ${r.last.text || (r.last.attach ? attachWord(r.last.attach) : '')}` : 'Нет сообщений')
/** The second line: what its agent does now while it works, else the last message. */
const snippet = computed(() => {
  const w = workingIn(props.room.id)
  return w ? agentStatusText(w) : lastLine(props.room)
})
const madeTip = computed(() => {
  const made = props.room.createdAt ? `Создан ${chatMadeOn(props.room.createdAt, props.today).full}` : ''
  const upd = chatUpdatedAt(props.room)
  return [made, upd && upd !== props.room.createdAt ? `обновлён ${chatMadeOn(upd, props.today).full}` : ''].filter(Boolean).join(' · ')
})
const removable = computed(() => !isComment(props.room) && !props.room.space)
</script>

<template>
  <span class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
    <!-- the chat's icon: its emoji, else what it is; its AI at work (seen from the list, the chat left) — a green frame pulsing -->
    <span
      class="tw:relative tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:rounded-r2 tw:border tw:border-border-2 tw:bg-panel tw:text-muted tw:[&.picked]:border-accent/60 tw:[&.work]:border-up tw:[&.work]:text-up-fg tw:[&.work]:animate-[ChatIcon-work_1.6s_ease-in-out_infinite]"
      :class="{ picked, work: status === 'working' }"
      :title="status === 'working' ? 'ИИ работает в этом чате' : undefined"
    >
      <span v-if="emoji.emoji" class="tw:font-emoji tw:text-[13px] tw:leading-none">{{ emoji.emoji }}</span>
      <Icon v-else :name="MARKS[kind].icon ?? (isComment(room) ? 'quote' : 'chat')" :size="12" />
    </span>
    <span class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-1">
      <span class="tw:flex tw:items-center tw:gap-5 tw:min-w-0">
        <Icon v-if="look.icon" :name="look.icon" :size="12" class="tw:flex-none" :class="look.cls" :title="look.title" />
        <Icon v-if="isPinned(room.id)" name="pin" :size="10" class="tw:flex-none tw:text-muted" title="Закреплён" />
        <Icon v-if="MARKS[kind].icon && emoji.emoji" :name="MARKS[kind].icon!" :size="11" class="tw:flex-none tw:text-muted" :title="MARKS[kind].title" />
        <b class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px] tw:font-medium" :class="{ 'tw:italic': isComment(room) }">{{ emoji.text }}</b>
        <Icon v-if="lost" name="alertTriangle" :size="11" class="tw:flex-none tw:text-warn-fg" />
        <b v-if="unreadOf(room)" class="tw:flex-none tw:min-w-16 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-accent tw:text-on-accent-btn tw:text-[10.5px] tw:leading-16 tw:text-center">{{ unreadOf(room) }}</b>
        <span v-if="room.createdAt" class="tw:flex-none tw:text-muted tw:text-[10.5px] tw:tabular-nums" :class="{ 'tw:group-hover:hidden': removable }" :title="madeTip">{{ madeStamp(room.createdAt, today) }}</span>
        <button v-if="removable" type="button" class="tw:hidden tw:group-hover:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-16 tw:-my-2 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-down-fg" :title="room.members.length > 1 ? 'Выйти из чата' : 'Удалить чат'" @click.stop="emit('remove')"><Icon name="trash" :size="12" /></button>
      </span>
      <span class="tw:flex tw:items-center tw:gap-5 tw:min-w-0 tw:text-muted tw:text-[11.5px]">
        <!-- what it is bound to: one — its name, several — their count -->
        <span v-for="b in badges" :key="b.icon" class="tw:inline-flex tw:flex-none tw:items-center tw:gap-3 tw:max-w-120 tw:h-16 tw:px-4 tw:rounded-r2 tw:bg-wash/6 tw:text-text-2 tw:text-[10.5px]" :title="`${b.what}:\n${b.badge.hint}`">
          <Icon :name="b.icon" :size="10" class="tw:flex-none" />
          <span v-if="b.badge.name" class="tw:min-w-0 tw:truncate">{{ b.badge.name }}</span>
          <b v-else class="tw:font-semibold tw:tabular-nums">{{ b.badge.count }}</b>
        </span>
        <span class="tw:flex-1 tw:min-w-0 tw:truncate" :class="{ 'tw:text-accent-fg': status === 'working' }">{{ snippet }}</span>
      </span>
    </span>
  </span>
</template>
