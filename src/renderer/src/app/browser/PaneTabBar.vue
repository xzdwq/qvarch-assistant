<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../../components/Icon.vue'
import type { BPane } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'
import TabBarTools from './TabBarTools.vue'
import TabChip from './TabChip.vue'
import TabGroupHead from './TabGroupHead.vue'

/**
 * A pane's strip: pinned tabs, groups (folded into one item, open on a click), the other tabs — dragged to reorder,
 * into a group, to the other pane, to split; a new tab, the tabs' own buttons.
 */
const props = defineProps<{ p: BPane; pi: number }>()
const view = useBrowserView()
const { newTab } = view.tabs
const { itemsOf } = view.strip
const items = computed(() => itemsOf(props.p))
</script>

<template>
  <div class="tbar tw:flex-none tw:flex tw:items-center tw:gap-2 tw:h-36 tw:pt-0 tw:pr-6 tw:pb-0 tw:pl-4 tw:bg-bg">
    <div class="tscroll tw:flex-1 tw:min-w-0 tw:flex tw:items-end tw:self-stretch tw:gap-2 tw:overflow-x-auto tw:scrollbar-none">
      <TransitionGroup tag="div" name="tabmv" class="tlist tw:relative tw:flex tw:items-end tw:gap-2 tw:min-w-0">
        <template v-for="it in items" :key="it.kind === 'tab' ? it.id : `g:${it.group.id}`">
          <TabChip v-if="it.kind === 'tab'" :id="it.id" :pi="pi" :active="p.active === it.id" :pinned="it.pinned" :group="it.group" />
          <TabGroupHead v-else :pi="pi" :group="it.group" :open="it.open" :span="it.span" />
        </template>
      </TransitionGroup>
      <button class="tnew tw:flex-none tw:self-end tw:mb-4 tw:inline-flex tw:p-5 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:hover:bg-wash/7 tw:hover:text-text tw:hover:enabled:border-border-3" title="Новая вкладка (Ctrl+T)" @click="newTab(pi)"><Icon name="plus" :size="13" /></button>
    </div>
    <TabBarTools />
  </div>
</template>

<style scoped src="./PaneTabBar.css"></style>
