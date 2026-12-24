<script setup lang="ts">
import { nextTick, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { addPreset, freePresetName, presetInitials, removePreset, renamePreset, selectPreset, stepPreset } from '@nb/commands/notePresets'
import { newPresetId, presetStore, shownPreset } from '@nb/workspace/notePresets'

/**
 * The templates' switch at the top of the narrow panel: the current one's initials; the wheel steps through them;
 * a click opens the list — pick one, its name edited in place, a new one, a copy, removed (asked again).
 */
const btn = ref<HTMLElement>()
const nameInput = ref<HTMLInputElement>()
const open = ref(false)
/** «Удалить» pressed once: asks again. */
const sure = ref(false)

async function toggle(): Promise<void> {
  open.value = !open.value
  sure.value = false
  if (!open.value) return
  await nextTick()
  nameInput.value?.select()
}
function onWheel(e: WheelEvent): void {
  if (!e.deltaY) return
  presetStore.value = stepPreset(presetStore.value, e.deltaY > 0 ? 1 : -1)
}
function pick(id: string): void {
  presetStore.value = selectPreset(presetStore.value, id)
  sure.value = false
}
function rename(e: Event): void {
  const p = shownPreset.value
  const el = e.target as HTMLInputElement
  if (p) presetStore.value = renamePreset(presetStore.value, p.id, el.value)
  el.value = shownPreset.value?.name ?? ''
}
async function make(copy: boolean): Promise<void> {
  const s = presetStore.value
  const p = shownPreset.value
  const items = copy && p ? p.items.map((i) => ({ ...i, id: newPresetId() })) : []
  presetStore.value = addPreset(s, newPresetId(), freePresetName(s, copy ? p?.name : undefined), items)
  sure.value = false
  await nextTick()
  nameInput.value?.select()
}
function remove(): void {
  const p = shownPreset.value
  if (!p) return
  if (!sure.value) return void (sure.value = true)
  presetStore.value = removePreset(presetStore.value, p.id)
  sure.value = false
}
const ROW = 'tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-text tw:whitespace-nowrap tw:hover:not-[&.on]:bg-hover tw:[&.on]:bg-accent/16 tw:[&.on]:text-accent-fg'
</script>

<template>
  <button
    ref="btn"
    class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-wash/4 tw:text-text-2 tw:text-[10px] tw:font-semibold tw:tracking-[0.02em] tw:cursor-pointer tw:hover:bg-wash/9 tw:hover:text-text tw:[&.on]:border-accent/60 tw:[&.on]:text-accent-fg"
    :class="{ on: open }"
    :title="shownPreset ? `Шаблон «${shownPreset.name}» · клик — список шаблонов, колесо — следующий` : 'Шаблоны заметки — создать первый'"
    @mousedown.prevent
    @click="toggle"
    @wheel.prevent="onWheel"
  >
    <template v-if="shownPreset">{{ presetInitials(shownPreset.name) }}</template>
    <Icon v-else name="clipboardList" :size="13" />
  </button>
  <Popover v-model:open="open" :anchor="btn" :width="230" align-left class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-2 tw:max-h-[min(440px,70vh)] tw:p-6 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <template v-if="shownPreset">
      <input
        ref="nameInput"
        :value="shownPreset.name"
        class="tw:flex-none tw:h-26 tw:mb-4 tw:px-8 tw:border tw:border-line-field tw:rounded-r2 tw:bg-field tw:text-text tw:outline-none tw:focus:border-accent"
        title="Название шаблона"
        spellcheck="false"
        @change="rename"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
      <div class="tw:flex tw:flex-col tw:gap-1 tw:min-h-0 tw:overflow-y-auto">
        <button v-for="p in presetStore.presets" :key="p.id" :class="[ROW, { on: p.id === shownPreset.id }]" :title="`${p.name}: ${p.items.length} элем.`" @click="pick(p.id)">
          <span class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-18 tw:rounded-r1 tw:bg-wash/6 tw:text-[9.5px] tw:font-semibold">{{ presetInitials(p.name) }}</span>
          <span class="tw:min-w-0 tw:truncate">{{ p.name }}</span>
          <span class="tw:flex-1"></span>
          <span class="tw:flex-none tw:text-muted tw:text-[11px]">{{ p.items.length }}</span>
        </button>
      </div>
      <span class="tw:flex-none tw:h-1 tw:my-3 tw:bg-border"></span>
    </template>
    <div class="tw:flex tw:flex-none tw:items-center tw:gap-2">
      <button :class="ROW" class="tw:flex-1" title="Новый пустой шаблон" @click="make(false)"><Icon name="plus" :size="13" />Новый</button>
      <button v-if="shownPreset" :class="ROW" class="tw:w-26 tw:justify-center tw:px-0" title="Копия этого шаблона" @click="make(true)"><Icon name="copy" :size="13" /></button>
      <button v-if="shownPreset" :class="[ROW, { on: sure }]" class="tw:justify-center tw:[&.on]:text-down-fg tw:[&.on]:bg-down/12" :title="sure ? 'Нажмите ещё раз, чтобы удалить' : 'Удалить этот шаблон'" @click="remove"><Icon name="trash" :size="13" /><span v-if="sure">Удалить?</span></button>
    </div>
  </Popover>
</template>
