<script setup lang="ts" generic="T extends HttpNode">
/** A node's tabs — its features' — and the open one's screen. */
import { computed, watch } from 'vue'
import { VIEW_TAB } from '@renderer/lib/tabLook'
import type { HttpNode } from '@shared/http'
import { foldersOf } from '@shared/httpInherit'
import type { HttpTab } from './httpFeature'
import type { HttpTabView } from './httpFeatureViews'
import { TAB, TAB_COUNT, TABS_ROW } from './httpLook'
import { useHttpView } from './httpViewContext'

const props = defineProps<{ node: T; tabs: readonly HttpTab<T>[]; views: ReadonlyMap<string, HttpTabView<T>> }>()
const open = defineModel<string>({ required: true })
const { doc, varMap } = useHttpView().collection
const there = computed(() => props.tabs.filter((t) => t.shown?.(props.node, varMap.value) ?? true))
const tab = computed(() => there.value.find((t) => t.id === open.value) ?? there.value[0])
// (a part the node is made without: there before its screen reads it)
watch([tab, () => props.node.id], () => tab.value.prepare?.(props.node), { immediate: true, flush: 'sync' })
const shown = computed(() => {
  const v = props.views.get(tab.value.id)
  return v && { view: v.view, given: v.bind(props.node, foldersOf(doc.items, props.node.id)) }
})
</script>

<template>
  <div :class="TABS_ROW">
    <button v-for="t in there" :key="t.id" :class="[TAB, VIEW_TAB, { on: tab === t }]" @click="open = t.id">{{ t.label }}<i v-if="t.count(node)" :class="TAB_COUNT">{{ t.count(node) }}</i></button>
  </div>
  <div class="pane tw:flex-[1_1_45%] tw:min-h-0 tw:overflow-y-auto tw:py-2 tw:px-0">
    <component :is="shown.view" v-if="shown" :key="`${node.id}-${tab.id}`" v-bind="shown.given" />
  </div>
</template>
