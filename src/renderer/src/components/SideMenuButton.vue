<script setup lang="ts">
/**
 * Where a panel stands — one button for every place that has a side (the notes' side, the notes' split, the agent
 * panel): its icon shows the side now, its menu lists the sides allowed (the one now checked), the caller's own items
 * before them (how it is shown) and after them (hide it, undo the split).
 */
import { computed } from 'vue'
import { PANEL_SIDE_LOOK, type PanelSide } from '@shared/panelSides'
import MenuButton, { type MenuItem } from './MenuButton.vue'

const props = withDefaults(
  defineProps<{
    sides: readonly PanelSide[]
    /** The side now (none — the panel is not there: nothing checked, the button shows `icon`). */
    side?: PanelSide
    title: string
    /** The button's icon while there is no side. */
    icon?: string
    before?: MenuItem[]
    after?: MenuItem[]
    active?: boolean
    btnClass?: string
    width?: number
  }>(),
  { icon: 'sidebar', before: () => [], after: () => [], width: 200 },
)
const emit = defineEmits<{ pick: [side: PanelSide] }>()

const items = computed((): MenuItem[] => [
  ...props.before,
  ...props.sides.map((s, i) => ({ label: PANEL_SIDE_LOOK[s].label, icon: props.side === s ? 'check' : PANEL_SIDE_LOOK[s].icon, separated: !i, run: () => emit('pick', s) })),
  ...props.after.map((it, i) => (i ? it : { ...it, separated: true })),
])
</script>

<template>
  <MenuButton :icon="side ? PANEL_SIDE_LOOK[side].icon : icon" :title="title" :items="items" :width="width" :active="active" :btn-class="btnClass" />
</template>
