<script setup lang="ts">
/**
 * One entry of a place's tree: a folder opens in place (its entries read when first opened), a file is shown. Each row
 * drags its full path (into a message: the agent reads it there), a double click opens it by the system (a folder —
 * Explorer; a file — shown in its folder, never run).
 */
import { computed, ref } from 'vue'
import type { PlaceEntry } from '@shared/agent/places'
import Icon from '@renderer/components/Icon.vue'

defineOptions({ name: 'PlaceNode' })
const props = defineProps<{ path: string; entry: PlaceEntry; depth: number }>()
const emit = defineEmits<{ say: [text: string] }>()

const open = ref(false)
const kids = ref<PlaceEntry[]>()
const more = ref(0)
const loading = ref(false)
const sep = computed(() => (props.path.includes('\\') ? '\\' : '/'))
const childPath = (name: string) => `${props.path}${props.path.endsWith(sep.value) ? '' : sep.value}${name}`

async function toggle(): Promise<void> {
  if (!props.entry.dir) return
  open.value = !open.value
  if (!open.value || kids.value || loading.value) return
  loading.value = true
  try {
    const r = await window.qa.placeList(props.path)
    kids.value = r.entries
    more.value = r.more
  } catch (e) {
    open.value = false
    emit('say', e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
}
function drag(e: DragEvent): void {
  e.dataTransfer?.setData('text/plain', props.path)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}
const openBySystem = () => void window.qa.placeOpen(props.path).catch((e: unknown) => emit('say', e instanceof Error ? e.message : String(e)))
</script>

<template>
  <div
    class="tw:flex tw:items-center tw:gap-5 tw:h-22 tw:pr-6 tw:rounded-r2 tw:text-[12px] tw:whitespace-nowrap tw:cursor-default tw:hover:bg-white/5"
    :style="{ paddingLeft: `${4 + depth * 12}px` }"
    :title="`${path}\nПеретащите в сообщение — ИИ получит путь · двойной щелчок — открыть`"
    draggable="true"
    @dragstart="drag"
    @click="toggle"
    @dblclick.stop="openBySystem"
  >
    <Icon :name="entry.dir ? (open ? 'chevronDown' : 'chevronRight') : 'minus'" :size="10" class="tw:flex-none tw:text-dim" :class="{ 'tw:invisible': !entry.dir }" />
    <Icon :name="entry.dir ? (open ? 'folderOpen' : 'folder') : 'file'" :size="12" class="tw:flex-none" :class="entry.dir ? 'tw:text-accent-fg' : 'tw:text-muted'" />
    <span class="tw:min-w-0 tw:truncate">{{ entry.name }}</span>
  </div>
  <template v-if="open">
    <p v-if="loading" class="tw:m-0 tw:h-20 tw:text-dim tw:text-[11px]" :style="{ paddingLeft: `${30 + depth * 12}px` }">…</p>
    <PlaceNode v-for="k in kids" :key="k.name" :path="childPath(k.name)" :entry="k" :depth="depth + 1" @say="emit('say', $event)" />
    <p v-if="!loading && kids && !kids.length" class="tw:m-0 tw:h-20 tw:text-dim tw:text-[11px]" :style="{ paddingLeft: `${30 + depth * 12}px` }">пусто</p>
    <p v-if="more" class="tw:m-0 tw:h-20 tw:text-dim tw:text-[11px]" :style="{ paddingLeft: `${30 + depth * 12}px` }">… и ещё {{ more }}</p>
  </template>
</template>
