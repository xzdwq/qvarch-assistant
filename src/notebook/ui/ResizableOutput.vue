<script setup lang="ts">
/**
 * What a block gives (an answer, a value, a log), its height dragged by the bottom edge and kept in the block; a double
 * click — back to its own. Not dragged — as tall as it is, within its parts' own limits.
 * The limits come from here as `--out-h`: with `inner` the part inside scrolls by itself (a grid with a fixed head, an
 * editor) — it gets the height; else all of it scrolls here as one, its parts not limited.
 * A part says its own limit so: `max-height: var(--out-h, 420px)`.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BLOCK_H } from '@nb/domain/blockInfo'
import HeightGrip from './HeightGrip.vue'

const props = defineProps<{ height?: number; inner?: boolean }>()
const emit = defineEmits<{ keep: [px: number | undefined] }>()
const dragged = ref<number>()
const height = computed(() => dragged.value ?? props.height)
// (the dragged one holds till the block has it: no jump back in between)
watch(
  () => props.height,
  () => (dragged.value = undefined),
)
const style = computed(() => {
  if (!height.value) return undefined
  return props.inner ? { '--out-h': `${height.value}px` } : { '--out-h': 'none', maxHeight: `${height.value}px`, overflow: 'auto' }
})

const body = ref<HTMLElement>()
/** Its height now: a short output has nothing to drag. */
const shown = ref(0)
const seen = new ResizeObserver(() => (shown.value = body.value?.offsetHeight ?? 0))
onMounted(() => body.value && seen.observe(body.value))
onBeforeUnmount(() => seen.disconnect())
function reset(): void {
  dragged.value = undefined
  if (props.height) emit('keep', undefined)
}
</script>

<template>
  <div class="tw:min-w-0">
    <div ref="body" class="tw:min-w-0" :style="style"><slot /></div>
    <HeightGrip v-if="shown >= BLOCK_H.min" :height="shown" title="Потяните — выше или ниже · двойной клик — как было" @drag="(h) => (dragged = h)" @done="(h) => emit('keep', h)" @dblclick="reset" />
  </div>
</template>
