<script setup lang="ts">
/**
 * A chat's folders of the computer (its owner's AI reads there, whichever AI it is; Claude Code works in the first):
 * the button shows them — one by its name, several by their count; its menu turns each place pinned in the agent panel
 * on or off, adds another folder, takes them all away. Shown in the chat's head.
 */
import { computed, ref } from 'vue'
import { placeName } from '@shared/agent/places'
import { bindBadge } from '@shared/agent/panelList'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { places, placesOf, setRoomPlace, setRoomPlaces } from '@renderer/lib/agent/places'

const props = defineProps<{
  room: string
  /** The button's look (its place decides). */
  btnClass: string
  /** The folder's name beside the icon (hidden by the caller's own rule when narrow). */
  nameClass?: string
  size?: number
  disabled?: boolean
}>()
const emit = defineEmits<{ say: [text: string] }>()

const mine = computed(() => placesOf(props.room))
const has = (path: string) => mine.value.some((x) => x.toLowerCase() === path.toLowerCase())
const badge = computed(() => bindBadge(mine.value.map(placeName)))
/** The menu's rows: the chat's folders first (even one not pinned any more), then the other places. */
const rows = computed(() => [...mine.value, ...places.value.filter((p) => !has(p))])
const btn = ref<HTMLElement>()
const open = ref(false)

async function pick(): Promise<void> {
  open.value = false
  try {
    const path = await window.qa.placePick()
    if (path) setRoomPlace(props.room, path, true)
  } catch (e) {
    emit('say', e instanceof Error ? e.message : String(e))
  }
}
function clear(): void {
  open.value = false
  setRoomPlaces(props.room, [])
}
const title = computed(() =>
  mine.value.length
    ? `Папки проекта в контексте ИИ:\n${mine.value.join('\n')}\nИИ читает их файлы и правила (AGENTS.md, CLAUDE.md…) · щелчок — изменить`
    : 'Папки проекта для ИИ — выбрать из мест или другие: ИИ будет читать их файлы',
)
const item = 'tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-10 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:bg-accent/20'
</script>

<template>
  <button ref="btn" :class="[btnClass, { on: !!badge }]" :disabled="disabled" :title="title" @click="open = !open">
    <Icon :name="badge ? 'folder' : 'folderPlus'" :size="size ?? 11" />
    <span v-if="badge?.name" class="tw:min-w-0 tw:truncate" :class="nameClass">{{ badge.name }}</span>
    <b v-else-if="badge" class="tw:text-[10.5px] tw:font-semibold tw:tabular-nums">{{ badge.count }}</b>
  </button>
  <Popover v-model:open="open" :anchor="btn" class="tw:fixed tw:z-5000 tw:min-w-220 tw:max-w-360 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
    <div v-if="rows.length" class="tw:px-10 tw:pt-4 tw:pb-2 tw:text-dim tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em]">Папки чата</div>
    <button v-for="(path, i) in rows" :key="path" :class="[item, { 'tw:text-accent-fg': has(path) }]" :title="`${path}\nЩелчок — ${has(path) ? 'убрать из чата' : 'добавить в чат'}`" @click="setRoomPlace(room, path, !has(path))">
      <Icon :name="has(path) ? 'check' : 'folder'" :size="13" /><span class="tw:min-w-0 tw:truncate">{{ placeName(path) }}</span>
      <span v-if="i === 0 && has(path) && mine.length > 1" class="tw:ml-auto tw:pl-8 tw:text-dim tw:text-[11px]" title="Claude Code работает в первой папке, остальные читает">основная</span>
    </button>
    <button :class="item" @click="pick"><Icon name="folderPlus" :size="13" />Другая папка…</button>
    <template v-if="mine.length">
      <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
      <button :class="item" @click="clear"><Icon name="x" :size="13" />Без папок</button>
    </template>
  </Popover>
</template>
