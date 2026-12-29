<script setup lang="ts">
import { bLayout, type BPane } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'
import PaneFindBar from './PaneFindBar.vue'
import PaneNavBar from './PaneNavBar.vue'
import PanePage from './PanePage.vue'
import PaneTabBar from './PaneTabBar.vue'
import PaneTabColumn from './PaneTabColumn.vue'

/**
 * One pane of the section: its tabs (a row over the rest or a column beside it), its navigation and address line, its
 * page; the drop zones over the page while a tab is dragged.
 */
defineProps<{ p: BPane; pi: number }>()
const view = useBrowserView()
const { tabDrag, zone } = view.paneDrag
const { inColumn } = view.tabsPlace
</script>

<template>
  <section class="pane tw:relative tw:min-w-0 tw:flex tw:[&.cur]:after:content-[''] tw:[&.cur]:after:absolute tw:[&.cur]:after:top-0 tw:[&.cur]:after:left-0 tw:[&.cur]:after:right-0 tw:[&.cur]:after:h-2 tw:[&.cur]:after:bg-(--pane-current) tw:[&.cur]:after:pointer-events-none" :class="[inColumn ? '' : 'tw:flex-col', { cur: bLayout.cur === pi && bLayout.panes.length > 1 }]" :style="{ flex: bLayout.panes.length > 1 ? `${pi ? 1 - bLayout.split : bLayout.split} 1 0` : '1 1 0' }" @pointerdown.capture="bLayout.cur = pi">
    <PaneTabColumn v-if="inColumn" :p="p" :pi="pi" />
    <PaneTabBar v-else :p="p" :pi="pi" />
    <div class="pbody tw:relative tw:flex-1 tw:min-w-0 tw:min-h-0 tw:flex tw:flex-col">
      <PaneNavBar :p="p" :pi="pi" />
      <PaneFindBar :p="p" />
      <PanePage :p="p" />
      <template v-if="tabDrag">
        <template v-if="bLayout.panes.length === 1 && p.tabs.length > 1">
          <div data-pop-mirror class="dz l tw:absolute tw:top-38 tw:bottom-0 tw:z-20 tw:flex tw:items-center tw:justify-center tw:border-2 tw:border-dashed tw:border-transparent tw:rounded-[4px] tw:text-transparent tw:text-[13px] tw:pointer-events-none tw:left-0 tw:w-[30%] tw:[&.hot]:border-accent tw:[&.hot]:bg-accent/14 tw:[&.hot]:text-accent-fg" :class="{ hot: zone?.side === 'left' }"><span class="">Разделить влево</span></div>
          <div data-pop-mirror class="dz r tw:absolute tw:top-38 tw:bottom-0 tw:z-20 tw:flex tw:items-center tw:justify-center tw:border-2 tw:border-dashed tw:border-transparent tw:rounded-[4px] tw:text-transparent tw:text-[13px] tw:pointer-events-none tw:right-0 tw:w-[30%] tw:[&.hot]:border-accent tw:[&.hot]:bg-accent/14 tw:[&.hot]:text-accent-fg" :class="{ hot: zone?.side === 'right' }"><span class="">Разделить вправо</span></div>
        </template>
        <div v-else-if="bLayout.panes.length > 1 && tabDrag.pane !== pi" class="dz all tw:absolute tw:top-38 tw:bottom-0 tw:z-20 tw:flex tw:items-center tw:justify-center tw:border-2 tw:border-dashed tw:border-transparent tw:rounded-[4px] tw:text-transparent tw:text-[13px] tw:pointer-events-none tw:left-0 tw:right-0 tw:[&.hot]:border-accent tw:[&.hot]:bg-accent/14 tw:[&.hot]:text-accent-fg" :class="{ hot: zone?.pane === pi }"><span class="">Перенести сюда</span></div>
      </template>
    </div>
  </section>
</template>
