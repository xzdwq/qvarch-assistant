<script setup lang="ts">
/**
 * The agent panel's head, one line: the list shown (every chat / one's own), a new chat of one's own (empty: the AI
 * is picked in it, at its input), pinned on the left or shown over the screen, closed. A chat open — its title and
 * the way back to the list. Narrow — the words hide, the icons stay.
 */
import type { ChatRoom } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import { newOwnChat } from '@renderer/lib/ownChats'
import { useAgentPanel } from './agentPanelContext'

defineProps<{ room?: ChatRoom }>()
const emit = defineEmits<{ say: [text: string] }>()
const p = useAgentPanel()

const TABS = [
  { id: 'own', icon: 'chat', label: 'Чаты', title: 'Чаты панели — вне документов' },
  { id: 'feed', icon: 'inbox', label: 'Лента', title: 'Все чаты: из документов, общие, комментарии' },
] as const satisfies ReadonlyArray<{ id: typeof p.tab.value; icon: string; label: string; title: string }>

/** A new empty chat of one's own, opened (one's agents come into it by themselves; whom to write — picked in it). */
async function create(): Promise<void> {
  try {
    const id = await newOwnChat()
    p.tab.value = 'own'
    p.show(id)
  } catch (e) {
    emit('say', e instanceof Error ? e.message : String(e))
  }
}
const btn ='tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:gap-5 tw:h-26 tw:min-w-26 tw:px-5 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg'</script>

<template>
  <div class="tw:@container tw:flex-none tw:flex tw:items-center tw:gap-4 tw:min-w-0 tw:h-38 tw:px-6 tw:border-b tw:border-border tw:whitespace-nowrap">
    <template v-if="room">
      <button :class="btn" title="К списку чатов" @click="p.room.value = undefined"><Icon name="chevronLeft" :size="15" /></button>
      <b class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text tw:text-[13px] tw:font-semibold">{{ room.title }}</b>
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
    <button :class="btn" title="Закрыть" @click="p.open.value = false"><Icon name="x" :size="14" /></button>
  </div>
</template>
