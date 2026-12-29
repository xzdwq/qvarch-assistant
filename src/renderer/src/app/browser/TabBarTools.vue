<script setup lang="ts">
import { computed } from 'vue'
import { TABS_PLACE_INFO, TABS_PLACES } from '@shared/browser'
import Icon from '../../components/Icon.vue'
import MenuButton from '../../components/MenuButton.vue'
import { bLayout } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'

/** The tabs' own buttons (in the row, in the column): where the tabs stand, the second pane. */
const view = useBrowserView()
const { toggleSplit } = view.tabs
const { place, inColumn } = view.tabsPlace
const places = computed(() => TABS_PLACES.map((id) => ({ label: TABS_PLACE_INFO[id].label, on: place.value === id, run: () => (place.value = id) })))
const split = computed(() => bLayout.panes.length > 1)
</script>

<template>
  <MenuButton icon="sidebar" title="Где вкладки: сверху, слева или справа" :items="places" :width="180" :align-left="inColumn && place === 'left'" btn-class="tw:[&:not(.on,:hover)]:text-muted tw:[&&&]:w-28 tw:[&&&]:h-28" />
  <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :class="{ on: split }" :title="split ? 'Одна колонка (вкладки соберутся слева)' : 'Разделить: вторая колонка со своими вкладками'" @click="toggleSplit"><Icon name="columns" :size="14" /></button>
</template>
