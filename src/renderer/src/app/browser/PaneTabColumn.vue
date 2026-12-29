<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Icon from '../../components/Icon.vue'
import type { BPane } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'
import TabBarTools from './TabBarTools.vue'
import TabChip from './TabChip.vue'
import TabGroupHead from './TabGroupHead.vue'

/**
 * A pane's tabs in a column beside its page: the pinned ones as a grid of icons, the groups (each folded on its own),
 * the other tabs, a new tab; the tabs' own buttons at the bottom. Its edge by the page is dragged — the width; narrow,
 * it shows icons alone.
 */
const props = defineProps<{ p: BPane; pi: number }>()
const view = useBrowserView()
const { newTab } = view.tabs
const { itemsOf } = view.strip
const { place, width, icons, onColumnResize } = view.tabsPlace
const items = computed(() => itemsOf(props.p))
const column = ref<HTMLElement>()
// the shown tab kept in sight (a new one at the end of a long column, one shown by a key)
watch(
  () => props.p.active,
  (id) => id && void nextTick(() => column.value?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })),
  { immediate: true },
)
</script>

<template>
  <aside
    ref="column"
    class="tbar tw:relative tw:flex-none tw:flex tw:flex-col tw:min-h-0 tw:max-w-[50%] tw:bg-bg tw:border-border"
    :class="place === 'right' ? 'tw:order-last tw:border-l' : 'tw:border-r'"
    :style="{ width: width + 'px' }"
  >
    <div class="tscroll tw:flex-1 tw:min-h-0 tw:overflow-x-hidden tw:overflow-y-auto tw:py-4" :class="icons ? 'tw:px-5 tw:scrollbar-none' : 'tw:px-6'">
      <TransitionGroup tag="div" name="tabmv" class="tlist tw:relative tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <template v-for="it in items" :key="it.kind === 'tab' ? it.id : `g:${it.group.id}`">
          <TabChip v-if="it.kind === 'tab'" :id="it.id" :pi="pi" :active="p.active === it.id" :pinned="it.pinned" :group="it.group" />
          <TabGroupHead v-else :pi="pi" :group="it.group" :open="it.open" :span="it.span" />
        </template>
      </TransitionGroup>
      <button class="tnew tw:flex tw:items-center tw:gap-7 tw:w-full tw:h-28 tw:mt-2 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:overflow-hidden tw:hover:bg-wash/7 tw:hover:text-text" :class="icons ? 'tw:justify-center tw:px-0' : 'tw:px-10'" title="Новая вкладка (Ctrl+T)" @click="newTab(pi)"><Icon name="plus" :size="13" /><span v-if="!icons">Новая вкладка</span></button>
    </div>
    <div class="tw:flex-none tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:p-4 tw:border-t tw:border-t-border" :class="icons ? 'tw:justify-center' : 'tw:justify-end'"><TabBarTools /></div>
    <span class="tw:absolute tw:top-0 tw:bottom-0 tw:z-3 tw:w-6 tw:cursor-col-resize tw:touch-none tw:hover:bg-accent-line" :class="place === 'right' ? 'tw:-left-3' : 'tw:-right-3'" title="Потяните — ширина" @pointerdown.prevent="onColumnResize($event, column)"></span>
  </aside>
</template>

<style scoped src="./PaneTabBar.css"></style>
