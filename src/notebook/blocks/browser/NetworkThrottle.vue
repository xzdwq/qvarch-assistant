<script setup lang="ts">
/**
 * The network of a note's browser held back, as in DevTools: one key with its presets in a menu. The choice is the
 * block's (`network:` in its body) — its tabs and the Playwright scenarios run in it get it.
 */
import { computed, ref } from 'vue'
import { NETWORK_PRESETS, networkLabel, parseNetwork, presetFor, type NetworkProfile } from '@shared/browser/networkThrottle'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'

const props = defineProps<{ modelValue?: NetworkProfile; error?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: NetworkProfile | undefined] }>()

const open = ref(false)
const btn = ref<HTMLElement>()
const preset = computed(() => (props.modelValue ? presetFor(props.modelValue) : undefined))
/** On the key: the preset's short name (own numbers — their delay); not limited — only the icon. */
const short = computed(() => (props.modelValue ? (preset.value?.short ?? `${props.modelValue.latency} мс`) : ''))
const title = computed(() => (props.error ? `Сеть: ${props.error}` : `Сеть: ${networkLabel(props.modelValue)} — ограничить, как в DevTools (вкладки и сценарии этого браузера)`))
function pick(id: string | undefined): void {
  open.value = false
  emit('update:modelValue', id ? parseNetwork(id) : undefined)
}
</script>

<template>
  <button ref="btn" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:gap-4 tw:min-w-28 tw:h-28 tw:py-0 tw:px-6 tw:border-0 tw:rounded-[6px] tw:bg-transparent tw:text-text-2 tw:text-[11.5px] tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:[&.lim]:bg-warn/18 tw:[&.lim]:text-warn-fg tw:[&.bad]:text-down-fg" :class="{ lim: !!modelValue, bad: !!error }" :title="title" @mousedown.prevent @click="open = !open">
    <Icon name="gauge" :size="13" /><span v-if="short">{{ short }}</span>
  </button>
  <Popover v-model:open="open" :anchor="btn" :width="240" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <p class="tw:m-0 tw:pt-2 tw:px-8 tw:pb-4 tw:text-muted tw:text-[11.5px]">Ограничение сети</p>
    <button class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:whitespace-nowrap tw:hover:bg-hover tw:[&.cur]:bg-accent-soft" :class="{ cur: !modelValue }" @click="pick(undefined)">Без ограничений</button>
    <button v-for="p in NETWORK_PRESETS" :key="p.id" class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:whitespace-nowrap tw:hover:bg-hover tw:[&.cur]:bg-accent-soft" :class="{ cur: preset?.id === p.id }" @click="pick(p.id)">
      <span class="tw:flex-1 tw:min-w-0 tw:truncate">{{ p.title }}</span>
      <span v-if="!p.profile.offline" class="tw:flex-none tw:text-muted tw:font-data tw:text-[10.5px]">{{ p.profile.latency }} мс · ↓{{ p.profile.downKbps }}</span>
    </button>
    <p v-if="modelValue && !preset" class="tw:m-0 tw:py-4 tw:px-8 tw:text-muted tw:text-[11.5px]">Сейчас: {{ networkLabel(modelValue) }}</p>
    <p class="tw:m-0 tw:pt-4 tw:px-8 tw:pb-2 tw:text-muted tw:text-[11px] tw:whitespace-normal">Свои числа — строкой в блоке: network: 300ms 1000kbps 500kbps</p>
  </Popover>
</template>
