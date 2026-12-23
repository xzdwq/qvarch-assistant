<script setup lang="ts">
/** A chart's scene on the SVG (modelScene): its grid, shapes, rectangles, dots and texts; a hover — its tip. */
import { H, W, type Scene, type TextKind } from './modelScene'

defineProps<{ scene: Scene }>()
const emit = defineEmits<{ tip: [text: string] }>()
/** How each kind of text looks. */
const TEXT_CLASS: Record<TextKind, string> = {
  axis: 'tw:[fill:var(--muted)] tw:font-data tw:text-[11px]',
  label: 'tw:[fill:var(--text-2)] tw:font-ui tw:text-[12px]',
  value: 'tw:[fill:var(--text-hi)] tw:font-data tw:text-[11px]',
  total: 'tw:[fill:var(--text-hi)] tw:font-data tw:text-[18px] tw:font-semibold',
}
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="tw:w-full tw:max-h-320" preserveAspectRatio="xMidYMid meet">
    <line v-for="(g, i) in scene.grid" :key="`g${i}`" :x1="g.x1" :y1="g.y1" :x2="g.x2" :y2="g.y2" class="tw:stroke-1" :class="g.strong ? 'tw:[stroke:var(--border-3)]' : 'tw:[stroke:var(--border)]'" />
    <path
      v-for="(s, i) in scene.shapes"
      :key="`s${i}`"
      :d="s.d"
      :style="{ fill: s.fill ?? 'none', stroke: s.stroke ?? 'none' }"
      :fill-opacity="s.opacity ?? 1"
      :stroke-width="s.fill && s.stroke ? 1.5 : 2.2"
      stroke-linejoin="round"
      @mouseenter="s.tip && emit('tip', s.tip)"
      @mouseleave="emit('tip', '')"
    />
    <rect v-for="(r, i) in scene.rects" :key="`r${i}`" :x="r.x" :y="r.y" :width="Math.max(0, r.w)" :height="Math.max(0, r.h)" :style="{ fill: r.color }" :fill-opacity="r.opacity ?? 1" rx="2" @mouseenter="emit('tip', r.tip)" @mouseleave="emit('tip', '')" />
    <circle v-for="(p, i) in scene.dots" :key="`d${i}`" :cx="p.x" :cy="p.y" r="3.5" :style="{ fill: p.color }" @mouseenter="emit('tip', p.tip)" @mouseleave="emit('tip', '')" />
    <text v-for="(t, i) in scene.texts" :key="`t${i}`" :x="t.x" :y="t.y" :text-anchor="t.anchor" class="tw:pointer-events-none" :class="TEXT_CLASS[t.kind]">{{ t.text }}</text>
  </svg>
</template>
