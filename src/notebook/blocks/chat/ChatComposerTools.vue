<script setup lang="ts">
/**
 * The buttons beside a chat's input: the paperclip, the harness mode (and this chat's settings for it), the AI the
 * messages go to. In a row when there is room; in a narrow chat — inside one button's menu (ChatComposer decides).
 */
import type { ChatAgent } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import ChatAttachMenu from './ChatAttachMenu.vue'
import ChatAddressees from './ChatAddressees.vue'
import HarnessRoomSettings from './HarnessRoomSettings.vue'

defineProps<{ room: string; agents: ChatAgent[]; me: string; canHarness: boolean; sending: boolean; recording: boolean }>()
const harnessOn = defineModel<boolean>('harnessOn', { required: true })
const emit = defineEmits<{ files: [files: FileList]; notes: [rel: string, withRuns: boolean, dir: boolean] }>()
</script>

<template>
  <ChatAttachMenu :disabled="sending || recording" @files="(f) => emit('files', f)" @notes="(r, w, d) => emit('notes', r, w, d)" />
  <button
    v-if="canHarness && !recording"
    class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg"
    :class="{ on: harnessOn }"
    :title="harnessOn ? 'Режим harness: сообщение — цель работы (выключить)' : 'Режим harness: ИИ составит план с критериями и будет работать по шагам, сам проверяя результат'"
    @click="harnessOn = !harnessOn"
  >
    <Icon name="repeat" :size="15" />
  </button>
  <!-- the work about to start: this chat's settings for it -->
  <HarnessRoomSettings v-if="harnessOn && canHarness && !recording" :room="room" :size="15" />
  <!-- the AI every message goes to (not in the harness: its goal goes to one's own agent anyway) -->
  <ChatAddressees v-if="agents.length && !harnessOn" :room="room" :agents="agents" :me="me" :disabled="recording" />
</template>
