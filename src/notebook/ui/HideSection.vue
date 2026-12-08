<script setup lang="ts">
/**
 * The block's settings: what it hides from the AI (`hide` in its info line) — nothing, all it gives, or some fields,
 * picked from its value's fields or typed (`password`, `body.token`, `*.email`). The AI reads the keys, never these
 * values; the screen shows them as ••••••.
 */
import { computed, ref, watch } from 'vue'
import { parseHide } from '@shared/notebook/hiddenFields'
import Icon from '@renderer/components/Icon.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import type { HideSetting } from './blockSettings'

const props = defineProps<{ setting: HideSetting }>()
const HIDE_MODES = ['none', 'all', 'fields'] as const
type HideMode = (typeof HIDE_MODES)[number]
const MODE_LABEL: Record<HideMode, string> = { none: 'Нет', all: 'Всё', fields: 'Поля' }
const modeOf = (h: readonly string[] | undefined): HideMode => (!h ? 'none' : h.length ? 'fields' : 'all')
/** «Поля» chosen with none picked yet: kept here (written only once a field is added — `hide` alone hides all). */
const mode = ref<HideMode>(modeOf(props.setting.hide))
watch(
  () => props.setting.hide,
  (h) => {
    if (h || mode.value !== 'fields') mode.value = modeOf(h)
  },
)
const picked = computed(() => (mode.value === 'fields' ? (props.setting.hide ?? []) : []))
function choose(m: HideMode): void {
  mode.value = m
  if (m === 'none') props.setting.set(undefined)
  else if (m === 'all') props.setting.set([])
  else if (!props.setting.hide?.length) props.setting.set(undefined)
}
const typed = ref('')
/** The value's fields when the menu opened (its last result). */
const offered = props.setting.fields()
const options = computed(() => offered.filter((f) => !picked.value.includes(f)))
/** A field (or several, by commas) added — as `hide=` reads them. */
function add(v: string): void {
  const more = parseHide(v).filter((f) => !picked.value.includes(f))
  typed.value = ''
  if (more.length) props.setting.set([...picked.value, ...more])
}
function drop(f: string): void {
  const rest = picked.value.filter((x) => x !== f)
  // (the last one gone: nothing hidden — «Поля» stays chosen to pick again)
  props.setting.set(rest.length ? rest : undefined)
}
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6">
    <span class="tw:inline-flex tw:self-start tw:border tw:border-border-2 tw:rounded-[6px] tw:overflow-hidden">
      <button v-for="m in HIDE_MODES" :key="m" class="tw:h-24 tw:py-0 tw:px-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[12px] tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: mode === m }" @mousedown.prevent @click="choose(m)">{{ MODE_LABEL[m] }}</button>
    </span>
    <template v-if="mode === 'fields'">
      <span v-if="picked.length" class="tw:flex tw:flex-wrap tw:gap-4">
        <span v-for="f in picked" :key="f" class="tw:inline-flex tw:items-center tw:gap-2 tw:h-22 tw:pl-7 tw:pr-2 tw:rounded-[5px] tw:bg-panel-3 tw:font-data tw:text-[11.5px]">
          {{ f }}
          <button class="tw:inline-grid tw:place-items-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Не скрывать" @mousedown.prevent @click="drop(f)"><Icon name="x" :size="10" /></button>
        </span>
      </span>
      <SuggestInput v-model="typed" class="tw:h-28 tw:font-data" :options="options" placeholder="поле: password, body.token, *.email" title="Слово — поле на любой глубине; с точкой — путь от корня значения; * — любое поле" @commit="add" @cancel="typed = ''" />
      <span v-if="!offered.length" class="tw:text-muted tw:text-[11.5px]">Выполните блок — его поля появятся в подсказках.</span>
    </template>
    <span class="tw:text-muted tw:text-[11.5px]">ИИ видит ключи, но не значения. На экране — ••••••, клик показывает.</span>
  </div>
</template>
