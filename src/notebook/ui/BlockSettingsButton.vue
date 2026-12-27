<script setup lang="ts">
/** The gear in a block's head: its settings, a section each (BLOCK_SETTING_SECTIONS); lit when one is set. */
import { computed, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { BLOCK_SETTING_SECTIONS, type BlockSettings } from './blockSettings'

const props = defineProps<{ settings: BlockSettings }>()
const btn = ref<HTMLElement>()
const open = ref(false)
/** The sections this block has, each with its setting. */
const sections = computed(() => BLOCK_SETTING_SECTIONS.flatMap((s) => (props.settings[s.key] ? [{ ...s, setting: props.settings[s.key]! }] : [])))
const lit = computed(() => sections.value.filter((s) => s.isSet(s.setting)).map((s) => s.title))
</script>

<template>
  <span v-if="sections.length" ref="btn" class="nb-edit tw:inline-flex">
    <button
      class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:[&.on]:text-accent-fg tw:[&.on]:border-accent/50"
      :class="{ on: lit.length > 0 }"
      :title="lit.length ? `Настройки блока · ${lit.join(', ')}` : 'Настройки блока'"
      @mousedown.prevent
      @click="open = !open"
    >
      <Icon name="settings" :size="12" />
    </button>
    <Popover v-model:open="open" :anchor="btn" :width="300" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-10 tw:overflow-y-auto tw:p-10 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
      <section v-for="s in sections" :key="s.key" class="tw:flex tw:flex-none tw:flex-col tw:gap-6">
        <b class="tw:text-text-hi">{{ s.title }}</b>
        <component :is="s.component" :setting="s.setting" />
      </section>
    </Popover>
  </span>
</template>
