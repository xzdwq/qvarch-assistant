<script setup lang="ts">
/**
 * The app-wide search in the header: a narrow line till it is pressed (or its key is, from any page of the window), then
 * a field with what is found under it (SearchBox — loaded once the window is up). Left by Esc, the focus goes back to
 * where it was.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { hotkeyLabel } from '@shared/voice/hotkey'
import Icon from '../../components/Icon.vue'
import { lazyView } from '../../lib/lazyView'

const props = defineProps<{ hotkey?: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ text: [width: number] }>()
const loadBox = () => import('./SearchBox.vue')
const SearchBox = lazyView(loadBox)
const box = ref<{ focus: () => void }>()
const title = computed(() => `Поиск по всему приложению${props.hotkey ? ` · ${hotkeyLabel(props.hotkey)}` : ''}`)

/** Where the focus was in the window (a page of the browser the key was pressed in — main gives it back). */
let before: Element | null = null
function show(): void {
  if (open.value) return box.value?.focus()
  before = document.activeElement
  open.value = true
}
function close(back: boolean): void {
  open.value = false
  emit('text', 0)
  if (back && before instanceof HTMLElement && before.isConnected) before.focus()
  window.qa.searchLeft(back)
}
const off = window.qa.onSearchKey(show)
let idle = 0
onMounted(() => {
  // (a combination being taken as the window was loaded anew: taken no more)
  window.qa.hotkeyCapture(false)
  idle = requestIdleCallback(() => void loadBox(), { timeout: 8000 })
})
onBeforeUnmount(() => {
  off()
  cancelIdleCallback(idle)
})
</script>

<template>
  <div class="search-line tw:@container tw:self-center tw:min-w-0 tw:h-24 tw:[-webkit-app-region:no-drag]">
    <SearchBox v-if="open" ref="box" @text="emit('text', $event)" @close="close" />
    <button v-else type="button" class="tw:flex tw:items-center tw:gap-6 tw:w-full tw:h-full tw:py-0 tw:px-7 tw:cursor-pointer tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:text-[12px] tw:text-muted tw:whitespace-nowrap tw:overflow-hidden tw:hover:enabled:border-accent tw:hover:enabled:text-text" :title="title" aria-label="Поиск" @mousedown.prevent @click="show">
      <Icon name="search" :size="13" class="tw:flex-none" />
      <span class="tw:flex-1 tw:text-left tw:@max-[70px]:hidden">Поиск</span>
      <span v-if="hotkey" class="tw:flex-none tw:font-data tw:text-[10px] tw:text-dim tw:@max-[160px]:hidden">{{ hotkeyLabel(hotkey) }}</span>
    </button>
  </div>
</template>
