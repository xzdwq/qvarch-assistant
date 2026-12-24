<script setup lang="ts">
import { computed, ref } from 'vue'
import { imageEmbed, imageEmbedOf } from '@shared/vault'
import { useMediaFile } from '@nb/ui/useMediaFile'
import { useBlockReadonly } from '@nb/ui/blockReadonly'
import WidthGrip from '@nb/ui/WidthGrip.vue'
import Icon from '@renderer/components/Icon.vue'
import { vImageMenu, type ImageMenuItem } from '@renderer/lib/imageMenuItems'
import { useEscLayer } from '@renderer/lib/usePopover'

/**
 * A picture of the note: at the width its line says, else its own size — as wide as the note at most; its right edge
 * dragged changes the width. A click — the full size over everything (Esc / a click closes). Not here yet (a shared
 * note's, on its way from the server) — where it stands; shown the moment it comes.
 */
const props = defineProps<{ src: string; onChange?: (src: string) => void; onDelete?: () => void }>()
const pic = computed(() => imageEmbedOf(props.src))
const rel = computed(() => pic.value?.rel ?? '')
const { url, missing, waitText, coming } = useMediaFile(() => rel.value, 'image')
const full = ref(false)
useEscLayer(full, () => (full.value = false))

const readonly = useBlockReadonly()
/** Its own line of the picture's right-click menu. */
const menuItems = (): ImageMenuItem[] => (readonly.value || !props.onDelete ? [] : [{ label: 'Удалить', icon: 'trash', danger: true, run: props.onDelete }])
const box = ref<HTMLElement>()
const img = ref<HTMLImageElement>()
/** The width while its edge is dragged (written once, when let go). */
const dragW = ref<number>()
const width = computed(() => dragW.value ?? pic.value?.width)
const setWidth = (px?: number) => props.onChange?.(imageEmbed(rel.value, px))
</script>

<template>
  <div ref="box" class="im tw:group/im tw:relative tw:w-fit tw:max-w-full">
    <p v-if="missing" class="im-miss tw:m-0 tw:py-10 tw:px-12 tw:border tw:border-dashed tw:border-border-2 tw:rounded-[6px] tw:text-muted tw:text-[0.85em]" :class="{ 'tw:animate-[MediaWait-pulse_1.6s_ease-in-out_infinite]': coming }" :title="rel">{{ waitText ? `Изображение ${waitText}` : 'Изображение не найдено' }}</p>
    <img ref="img" v-image-menu="menuItems" class="tw:block tw:max-w-full tw:h-auto tw:rounded-[6px] tw:[box-shadow:0_0_0_1px_var(--border)] tw:cursor-zoom-in" v-else-if="url" :src="url" :style="width ? { width: `${width}px` } : undefined" alt="" draggable="false" title="Клик — в полный размер" @click="full = true" />
    <button v-if="url" class="im-full tw:absolute tw:top-6 tw:right-6 tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-[6px] tw:bg-(--image-tool-bg) tw:text-(--image-tool-fg) tw:opacity-0 tw:group-hover/im:opacity-100 tw:hover:enabled:bg-(--over-drawing-hover)" title="Открыть в полный размер" @mousedown.prevent @click="full = true"><Icon name="zoomIn" :size="14" /></button>
    <WidthGrip v-if="url && !missing && onChange && !readonly" :width="() => img?.offsetWidth ?? 0" :within="() => box?.parentElement" @drag="(px) => (dragW = px)" @done="setWidth" @reset="pic?.width && setWidth()" />
    <span v-if="dragW" class="tw:absolute tw:bottom-6 tw:right-10 tw:px-6 tw:rounded-[5px] tw:bg-(--image-tool-bg) tw:text-(--image-tool-fg) tw:text-[11.5px] tw:leading-[20px] tw:pointer-events-none">{{ dragW }} px</span>
    <Teleport to="body">
      <div v-if="full" class="qa-lightbox" @click="full = false"><img class="tw:block tw:max-w-full tw:h-auto tw:rounded-[6px] tw:[box-shadow:0_0_0_1px_var(--border)] tw:cursor-zoom-in" :src="url" alt="" /></div>
    </Teleport>
  </div>
</template>
