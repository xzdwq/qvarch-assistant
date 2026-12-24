<script setup lang="ts">
import { ref } from 'vue'
import ContextMenu from '../../components/ContextMenu.vue'
import Icon from '../../components/Icon.vue'
import type { MenuItem } from '../../components/MenuButton.vue'
import { split } from '../../lib/appSplit'
import { closeSplit, openPlace, swapSplit, toSplit, view, type Section } from '../../lib/views'

/**
 * The header's sections: a click shows one in the main area (the one in the split — its area takes the keyboard);
 * the right button — into the split / out of it, the two areas swapped.
 */
defineProps<{ sections: readonly Section[] }>()
const menu = ref<{ x: number; y: number; items: MenuItem[] }>()
function openMenu(e: MouseEvent, s: Section): void {
  const inSplit = split.section === s.id
  const items: MenuItem[] = inSplit
    ? [
        { label: 'Поменять местами с основной областью', icon: 'repeat', disabled: view.value === 'settings', run: swapSplit },
        { label: 'Убрать из сплита', icon: 'x', run: closeSplit },
      ]
    : [{ label: split.section ? 'В сплит (вместо текущего)' : 'В сплит', icon: 'splitView', run: () => toSplit(s.id) }]
  menu.value = { x: e.clientX, y: e.clientY, items }
}
</script>

<template>
  <nav class="seg nodrag tw:self-stretch tw:flex tw:items-stretch tw:gap-0" aria-label="Разделы">
    <button
      v-for="v in sections"
      :key="v.id"
      class="tw:cursor-default tw:inline-flex tw:items-center tw:gap-6 tw:bg-transparent tw:text-[12.5px] tw:text-muted tw:hover:enabled:not-[&.on]:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:not-[&.on]:text-text tw:relative tw:h-full tw:min-w-38 tw:py-0 tw:px-11 tw:justify-center tw:border-0 tw:rounded-none tw:[&&]:border-r tw:[&&]:border-r-border tw:[&.on]:bg-panel tw:[&.on]:text-accent-fg tw:[&.on]:after:content-[''] tw:[&.on]:after:absolute tw:[&.on]:after:left-0 tw:[&.on]:after:right-0 tw:[&.on]:after:top-0 tw:[&.on]:after:h-2 tw:[&.on]:after:bg-accent tw:[&.insplit]:text-accent-fg tw:[&.insplit]:after:content-[''] tw:[&.insplit]:after:absolute tw:[&.insplit]:after:left-10 tw:[&.insplit]:after:right-10 tw:[&.insplit]:after:bottom-4 tw:[&.insplit]:after:h-2 tw:[&.insplit]:after:rounded-[1px] tw:[&.insplit]:after:bg-accent/70"
      :class="{ on: view === v.id, insplit: split.section === v.id }"
      :title="split.section === v.id ? `${v.label} — в сплите · правая кнопка — убрать, поменять местами` : `${v.label} · правая кнопка — в сплит`"
      :aria-label="v.label"
      @click="openPlace(v.id)"
      @contextmenu.prevent="openMenu($event, v)"
    >
      <Icon :name="v.icon" :size="15" /><span v-if="view === v.id" class="vl tw:font-data tw:text-[11px] tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:@max-[980px]:hidden">{{ v.label }}</span>
    </button>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" :items="menu.items" @close="menu = undefined" />
  </nav>
</template>
