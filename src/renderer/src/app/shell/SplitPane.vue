<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { SPLIT_SIDES, splitAcross, splitSizeAt, type SplitSide } from '@shared/appSplit'
import type { PublicSettings } from '@shared/types'
import Icon from '../../components/Icon.vue'
import { focusArea, focusedArea, setSplitHost, split } from '../../lib/appSplit'
import { closeSplit, isKept, sectionLook, swapSplit, view, type BarView } from '../../lib/views'
import PlainSection from './PlainSection.vue'
import { appZoom } from '../../lib/appZoom'
import { windowBlock } from '../../lib/windowBlocks'

/**
 * The split's area: its head (the section, the areas swapped, its side, closed), the box its section is shown in (a
 * kept one is moved in by the window — lib/appSplit splitHost; another one is made here), its edge dragged for the
 * share. A press in it gives it the keyboard.
 */
const props = defineProps<{ settings: PublicSettings }>()
const emit = defineEmits<{ settings: [s: PublicSettings] }>()
const id = computed(() => split.section as BarView)
const look = computed(() => sectionLook(id.value))

const host = ref<HTMLElement>()
onMounted(() => setSplitHost(host.value))
onBeforeUnmount(() => setSplitHost(undefined, host.value))

/** Each side's name in the menu. */
/** Each side's arrow (a click moves the area there) and its hint. */
const SIDE_ARROWS: Record<SplitSide, { icon: string; label: string }> = {
  left: { icon: 'arrowLeft', label: 'Слева' },
  right: { icon: 'arrowRight', label: 'Справа' },
  top: { icon: 'arrowUp', label: 'Сверху' },
  bottom: { icon: 'arrowDown', label: 'Снизу' },
}
const across = computed(() => splitAcross(split.side))
/**
 * The area's flow: its edge (a gutter of its own, in the flow — a browser's page, a native view drawn over the window,
 * never covers it) first, facing the main area.
 */
const FLOW: Record<SplitSide, string> = { right: 'tw:flex-row', left: 'tw:flex-row-reverse', bottom: 'tw:flex-col', top: 'tw:flex-col-reverse' }
const dragging = ref(false)
/** The edge dragged: the share follows the pointer (the box both areas share is the parent's). */
function onEdgeDown(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement
  // (the gutter → the split's area → the box both areas share)
  const box = el.parentElement?.parentElement
  if (!box || e.button !== 0) return
  e.preventDefault()
  el.setPointerCapture(e.pointerId)
  dragging.value = true
  const move = (ev: PointerEvent) => (split.size = splitSizeAt(split.side, box.getBoundingClientRect(), { x: ev.clientX, y: ev.clientY }))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    dragging.value = false
    document.body.style.cursor = ''
  }
  document.body.style.cursor = across.value ? 'col-resize' : 'row-resize'
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
</script>

<template>
  <section
    class="splitpane tw:flex tw:min-w-0 tw:min-h-0"
    :class="FLOW[split.side]"
    :style="{ flex: `0 0 ${(split.size * 100).toFixed(2)}%` }"
    @pointerdown.capture="focusArea('split')"
    @focusin="focusArea('split')"
  >
    <!-- the gap between the two blocks is the edge to drag (a line shown in it while hovered, dragged) -->
    <span class="tw:group/edge tw:flex-none tw:flex tw:items-center tw:justify-center" :class="[across ? 'tw:w-6 tw:cursor-col-resize' : 'tw:h-6 tw:cursor-row-resize', { on: dragging }]" title="Потяните — размер области" @pointerdown="onEdgeDown">
      <i class="tw:rounded-[2px] tw:bg-border-2 tw:opacity-0 tw:group-hover/edge:opacity-100 tw:group-hover/edge:bg-accent tw:group-[.on]/edge:opacity-100 tw:group-[.on]/edge:bg-accent" :class="across ? 'tw:w-3 tw:h-36' : 'tw:h-3 tw:w-36'"></i>
    </span>
    <!-- a block of the window of its own, as the main one (its line lit while it has the keyboard); its content at the app's zoom -->
    <div v-bind="windowBlock" class="tw:flex-1 tw:flex tw:min-w-0 tw:min-h-0 tw:border tw:border-accent/35 tw:rounded-frame tw:bg-bg tw:overflow-hidden tw:[&.on]:border-accent/80" :class="{ on: focusedArea === 'split' }">
    <div class="tw:flex-1 tw:flex tw:flex-col tw:min-w-0 tw:min-h-0" :style="{ zoom: appZoom / 100 }">
    <header class="tw:flex-none tw:flex tw:items-center tw:gap-4 tw:h-30 tw:pl-10 tw:pr-4 tw:border-b tw:border-b-border tw:bg-panel tw:whitespace-nowrap tw:overflow-hidden">
      <Icon :name="look.icon" :size="13" class="tw:text-accent-fg" />
      <span class="tw:min-w-0 tw:truncate tw:font-data tw:text-[11px] tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">{{ look.label }}</span>
      <span class="tw:flex-1"></span>
      <button class="tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:disabled:opacity-40" :disabled="view === 'settings'" title="Поменять местами с основной областью" @click="swapSplit"><Icon name="repeat" :size="13" /></button>
      <span class="tw:inline-flex tw:items-center tw:gap-1 tw:mx-2 tw:p-1 tw:rounded-r2 tw:bg-bg" role="radiogroup" aria-label="Положение области">
        <button v-for="s in SPLIT_SIDES" :key="s" class="tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:not-[&.on]:bg-hover tw:hover:not-[&.on]:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg" :class="{ on: split.side === s }" role="radio" :aria-checked="split.side === s" :title="split.side === s ? `Область ${SIDE_ARROWS[s].label.toLowerCase()}` : `Переместить область: ${SIDE_ARROWS[s].label.toLowerCase()}`" @click="split.side = s"><Icon :name="SIDE_ARROWS[s].icon" :size="12" /></button>
      </span>
      <button class="tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Закрыть сплит (раздел вернётся на своё место)" @click="closeSplit"><Icon name="x" :size="14" /></button>
    </header>
    <div ref="host" class="splithost tw:relative tw:flex-1 tw:min-w-0 tw:min-h-0 tw:overflow-auto">
      <PlainSection v-if="!isKept(id)" :id="id" :settings="props.settings" @settings="(s) => emit('settings', s)" />
    </div>
    </div>
    </div>
  </section>
</template>
