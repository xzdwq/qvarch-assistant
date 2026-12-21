<script setup lang="ts">
/**
 * A chat's folder of the computer (its owner's AI reads there, whichever AI it is): the button shows it, its menu picks
 * one of the places pinned in the agent panel, another folder, or none. Shown in the chat's head.
 */
import { computed, ref } from 'vue'
import { placeName } from '@shared/agent/places'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { placeOf, places, setRoomPlace } from '@renderer/lib/agent/places'

const props = defineProps<{
  room: string
  /** The button's look (its place decides: a chip in the head, a round one at the input). */
  btnClass: string
  /** The folder's name beside the icon (hidden by the caller's own rule when narrow). */
  nameClass?: string
  size?: number
  disabled?: boolean
}>()
const emit = defineEmits<{ say: [text: string] }>()

const place = computed(() => placeOf(props.room))
const btn = ref<HTMLElement>()
const open = ref(false)

function give(path: string | undefined): void {
  open.value = false
  setRoomPlace(props.room, path)
}
async function pick(): Promise<void> {
  open.value = false
  try {
    const path = await window.qa.placePick()
    if (path) setRoomPlace(props.room, path)
  } catch (e) {
    emit('say', e instanceof Error ? e.message : String(e))
  }
}
const item = 'tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-10 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:bg-accent/20'
</script>

<template>
  <button
    ref="btn"
    :class="[btnClass, { on: !!place }]"
    :disabled="disabled"
    :title="place ? `Папка проекта в контексте ИИ: ${place}\nИИ читает её файлы · щелчок — сменить` : 'Папка проекта для ИИ — выбрать из мест или другую: ИИ будет читать её файлы'"
    @click="open = !open"
  >
    <Icon :name="place ? 'folder' : 'folderPlus'" :size="size ?? 11" />
    <span v-if="place" class="tw:min-w-0 tw:truncate" :class="nameClass">{{ placeName(place) }}</span>
  </button>
  <Popover v-model:open="open" :anchor="btn" class="tw:fixed tw:z-5000 tw:min-w-220 tw:max-w-360 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
    <div v-if="places.length" class="tw:px-10 tw:pt-4 tw:pb-2 tw:text-dim tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em]">Места</div>
    <button v-for="path in places" :key="path" :class="[item, { 'tw:text-accent-fg': path === place }]" :title="path" @click="give(path)">
      <Icon :name="path === place ? 'check' : 'folder'" :size="13" /><span class="tw:min-w-0 tw:truncate">{{ placeName(path) }}</span>
    </button>
    <button :class="item" @click="pick"><Icon name="folderPlus" :size="13" />Другая папка…</button>
    <template v-if="place">
      <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
      <button :class="item" @click="give(undefined)"><Icon name="x" :size="13" />Без папки</button>
    </template>
  </Popover>
</template>
