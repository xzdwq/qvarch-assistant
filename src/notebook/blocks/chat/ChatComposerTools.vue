<script setup lang="ts">
/**
 * The buttons beside a chat's input: the paperclip, the harness mode (and this chat's settings for it), whether one's own
 * AI asks before its risky steps, the AI the messages go to. In a row when there is room; in a narrow chat — inside one button's menu (ChatComposer decides).
 */
import { computed } from 'vue'
import type { ChatAgent } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import { autoApproveIn, setAutoApprove } from '@renderer/lib/agent/approvals'
import ChatAttachMenu from './ChatAttachMenu.vue'
import ChatAddressees from './ChatAddressees.vue'
import HarnessRoomSettings from './HarnessRoomSettings.vue'

const props = defineProps<{ room: string; agents: ChatAgent[]; me: string; canHarness: boolean; sending: boolean; recording: boolean }>()
/** One's own AI is here: its approval mode is shown (the same switch as in the chat's settings). */
const ownAgent = computed(() => props.agents.some((a) => a.owner === props.me))
const auto = computed(() => autoApproveIn(props.room).value)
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
  <button
    v-if="ownAgent && !recording"
    class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:text-warn-fg"
    :class="{ on: !auto }"
    :title="auto ? 'Рискованные шаги вашего ИИ (удалить, запустить код, поменять расширения) — без вопроса. Нажмите, чтобы спрашивать' : 'Рискованные шаги вашего ИИ — только после «Разрешить». Нажмите, чтобы разрешать сразу'"
    @click="setAutoApprove(room, !auto)"
  >
    <Icon :name="auto ? 'checkCheck' : 'hand'" :size="15" />
  </button>
  <!-- the work about to start: this chat's settings for it -->
  <HarnessRoomSettings v-if="harnessOn && canHarness && !recording" :room="room" :size="15" />
  <!-- the AI every message goes to (not in the harness: its goal goes to one's own agent anyway) -->
  <ChatAddressees v-if="agents.length && !harnessOn" :room="room" :agents="agents" :me="me" :disabled="recording" />
</template>
