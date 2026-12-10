<script setup lang="ts">
/**
 * In a chat's input row: the one AI its messages go to, by name (each sent with its `@Имя` in front). Picked once —
 * kept for every message after, until another is picked or none. One's own agents first, then the others' ones
 * open to call; an agent called in the text itself wins for that message.
 */
import { computed, ref } from 'vue'
import type { ChatAgent } from '@shared/transport/chat'
import { addresseeIn } from '@shared/transport/chatAddressees'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { pick, pickedIn } from './pickedAddressees'

const props = defineProps<{ room: string; agents: ChatAgent[]; me: string; disabled?: boolean }>()
const btn = ref<HTMLElement>()
const open = ref(false)
const chosen = computed(() => addresseeIn(pickedIn(props.room), props.agents))
/** The menu's parts: one's own, the others'. */
const parts = computed(() =>
  [
    { head: 'Мои ИИ', list: props.agents.filter((a) => a.owner === props.me) },
    { head: 'ИИ других участников', list: props.agents.filter((a) => a.owner !== props.me) },
  ].filter((p) => p.list.length),
)
function choose(id: string | undefined): void {
  pick(props.room, id)
  open.value = false
}
const row = 'tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:bg-hover tw:[&.on]:bg-accent/15 tw:[&.on]:text-accent-fg'
</script>

<template>
  <span ref="btn" class="tw:inline-flex tw:flex-none tw:min-w-0">
    <button
      type="button"
      class="tw:inline-flex tw:items-center tw:gap-6 tw:h-36 tw:min-w-36 tw:max-w-160 tw:py-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg"
      :class="[chosen ? 'tw:pl-10 tw:pr-12' : 'tw:justify-center tw:px-0', { on: chosen || open }]"
      :title="chosen ? `Сообщения идут ИИ «${chosen.name}» · @имя в тексте — разово другому` : 'Кому из ИИ идут сообщения (без @имени)'"
      :disabled="disabled"
      @click="open = !open"
    >
      <Icon name="sparkles" :size="15" class="tw:flex-none" />
      <span v-if="chosen" class="tw:min-w-0 tw:truncate">{{ chosen.name }}</span>
    </button>
  </span>
  <Popover v-model:open="open" :anchor="btn" :width="260" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-1 tw:p-6 tw:border tw:border-border-2 tw:rounded-[12px] tw:bg-pop tw:shadow-pop">
    <span class="tw:px-6 tw:pb-4 tw:text-muted tw:text-[11.5px]">Кому идут сообщения</span>
    <button type="button" :class="[row, { on: !chosen }]" @click="choose(undefined)"><Icon name="x" :size="12" class="tw:flex-none" />Никому из ИИ</button>
    <template v-for="p in parts" :key="p.head">
      <span class="tw:px-6 tw:pt-6 tw:pb-2 tw:text-muted tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em]">{{ p.head }}</span>
      <button v-for="a in p.list" :key="a.id" type="button" :class="[row, { on: chosen?.id === a.id }]" @click="choose(a.id)">
        <Icon name="sparkles" :size="12" class="tw:flex-none" />
        <span class="tw:min-w-0 tw:truncate">{{ a.name }}</span>
      </button>
    </template>
  </Popover>
</template>
