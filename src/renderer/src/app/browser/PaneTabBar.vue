<script setup lang="ts">
import { computed } from 'vue'
import { stripItems } from '@shared/browser'
import Icon from '../../components/Icon.vue'
import { bLayout, type BPane } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'
import TabChip from './TabChip.vue'
import TabGroupHead from './TabGroupHead.vue'

/**
 * A pane's strip: pinned tabs, groups (folded into one item, open on a click), the other tabs — dragged to reorder,
 * into a group, to the other pane, to split; a new tab, the split's button.
 */
const props = defineProps<{ p: BPane; pi: number }>()
const view = useBrowserView()
const { newTab, toggleSplit } = view.tabs
const { openGroupOf } = view.strip
const items = computed(() => stripItems(props.p, openGroupOf(props.p)))
</script>

<template>
  <div class="tbar tw:flex-none tw:flex tw:items-center tw:gap-2 tw:h-36 tw:pt-0 tw:pr-6 tw:pb-0 tw:pl-4 tw:bg-bg">
    <div class="tscroll tw:flex-1 tw:min-w-0 tw:flex tw:items-end tw:self-stretch tw:gap-2 tw:overflow-x-auto tw:scrollbar-none">
      <TransitionGroup tag="div" name="tabmv" class="tlist tw:relative tw:flex tw:items-end tw:gap-2 tw:min-w-0">
        <template v-for="it in items" :key="it.kind === 'tab' ? it.id : `g:${it.group.id}`">
          <TabChip v-if="it.kind === 'tab'" :id="it.id" :pi="pi" :active="p.active === it.id" :pinned="it.pinned" :group="it.group" />
          <TabGroupHead v-else :pi="pi" :group="it.group" :open="it.open" />
        </template>
      </TransitionGroup>
      <button class="tnew tw:flex-none tw:self-end tw:mb-4 tw:inline-flex tw:p-5 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:hover:bg-white/7 tw:hover:text-text tw:hover:enabled:border-border-3" title="Новая вкладка (Ctrl+T)" @click="newTab(pi)"><Icon name="plus" :size="13" /></button>
    </div>
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-white/7 tw:hover:enabled:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :class="{ on: bLayout.panes.length > 1 }" :title="bLayout.panes.length > 1 ? 'Одна колонка (вкладки соберутся слева)' : 'Разделить: вторая колонка со своими вкладками'" @click="toggleSplit"><Icon name="columns" :size="14" /></button>
  </div>
</template>

<style scoped src="./PaneTabBar.css"></style>
