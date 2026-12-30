<script setup lang="ts">
/** A simple setting drawn by its description (`settings.ts` of its page) and applied at once — the same one the search sets. */
import { computed, ref, watch } from 'vue'
import type { ActionValue } from '@shared/values/value'
import Icon from '../../components/Icon.vue'
import ChoiceButtons from './ChoiceButtons.vue'
import { settingForm, type SettingField } from './settingField'
import { keptValue, shownValue } from './settingRun'
import { useSettingsContext } from './settingsContext'
import { SWITCH, SWITCH_ROW } from './switchClass'

/** `row` — its name on the left, a line of its own; `column` — its short name above, in a narrow column under a heading. */
const props = withDefaults(defineProps<{ field: SettingField; place?: 'row' | 'column' }>(), { place: 'row' })
const { now, apply } = useSettingsContext()
const form = computed(() => settingForm(props.field, props.place))
const inColumn = computed(() => props.place === 'column')
/** (a switch in a row has its short words beside it) */
const name = computed(() => (inColumn.value || form.value !== 'switch' ? (props.field.label ?? props.field.title) : props.field.title))
const idle = computed(() => props.field.idle?.(now.value) ?? false)
const value = computed(() => props.field.read(now.value))
/** The variant picked (a colour, a number of one's own — none of them). */
const picked = computed(() => shownValue(props.field, now.value))
const own = computed(() => !props.field.options?.some((o) => o.id === picked.value))
/** The number as it is dragged or typed. */
const draft = ref<number | ''>(Number(value.value))
watch(value, (v) => (draft.value = Number(v)))
const set = (v: ActionValue): Promise<void> => apply(props.field.write(keptValue(props.field, v)))
/** The number kept: by its step and limits; nothing typed — as it was. */
async function setNumber(): Promise<void> {
  if (draft.value !== '') await set(draft.value)
  draft.value = Number(value.value)
}
const input = (e: Event): HTMLInputElement => e.target as HTMLInputElement
</script>

<template>
  <div>
    <label v-if="form === 'switch' && inColumn" :class="[SWITCH_ROW, { 'tw:opacity-50': idle }]" :title="field.about"><input :class="SWITCH" type="checkbox" :checked="value === true" :disabled="idle" @change="set(input($event).checked)" /><span class="tw:-order-1">{{ name }}</span></label>
    <div v-else class="tw:flex" :class="[inColumn ? 'tw:flex-col tw:gap-4 tw:py-4 tw:text-[12px]' : 'tw:items-center tw:gap-14 tw:min-h-30', { 'tw:opacity-50': idle }]" :title="field.about">
      <span class="tw:flex-none" :class="inColumn ? 'tw:text-muted' : 'tw:w-170 tw:text-text-2'">{{ name }}</span>
      <ChoiceButtons v-if="form === 'buttons'" :model-value="String(picked)" :options="field.options ?? []" :disabled="idle" @update:model-value="(v) => v !== undefined && set(v)" />
      <select v-else-if="form === 'select'" class="tw:max-w-full" :value="String(picked)" :disabled="idle" :aria-label="name" @change="set(input($event).value)">
        <option v-for="o in field.options" :key="o.id" :value="o.id">{{ o.title }}</option>
        <option v-if="own" :value="String(picked)">{{ picked }} {{ field.unit }}</option>
      </select>
      <span v-else-if="form === 'swatches'" class="tw:inline-flex tw:gap-8 tw:items-center">
        <button v-for="o in field.options" :key="o.id" class="tw:w-24 tw:h-24 tw:p-0 tw:border-2 tw:border-transparent tw:rounded-r2 tw:[outline:1px_solid_var(--border-2)] tw:cursor-pointer tw:[&.on]:border-bg tw:[&.on]:[outline:2px_solid_var(--text-hi)] tw:hover:enabled:not-[&.on]:border-border-3" :class="{ on: picked === o.id }" :style="{ background: `var(${o.cssVar})` }" :title="o.title" @click="set(o.id)"></button>
        <label class="tw:relative tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-2 tw:border-transparent tw:rounded-r2 tw:[outline:1px_solid_var(--border-2)] tw:cursor-pointer tw:text-on-accent tw:[&.on]:border-bg tw:[&.on]:[outline:2px_solid_var(--text-hi)]" :class="{ on: own }" title="Свой цвет" :style="{ background: String(value) }"><input class="tw:absolute tw:inset-0 tw:opacity-0 tw:cursor-pointer" type="color" :value="String(value)" @change="set(input($event).value)" /><Icon name="pencil" :size="11" /></label>
      </span>
      <span v-else-if="form === 'slider'" class="tw:flex tw:items-center tw:gap-10"><input v-model.number="draft" class="tw:flex-1 tw:min-w-0 tw:[accent-color:var(--accent-edge)]" type="range" :min="field.min" :max="field.max" :step="field.step ?? 1" :disabled="idle" :aria-label="name" @change="setNumber" /><b class="tw:min-w-40 tw:tabular-nums tw:font-data">{{ draft }} {{ field.unit }}</b></span>
      <input v-else-if="form === 'input'" v-model.number="draft" type="number" :min="field.min" :max="field.max" :step="field.step ?? 1" :disabled="idle" :aria-label="name" @change="setNumber" />
      <label v-else :class="SWITCH_ROW"><input :class="SWITCH" type="checkbox" :checked="value === true" :disabled="idle" @change="set(input($event).checked)" /><span class="tw:-order-1">{{ field.label ?? field.title }}</span></label>
    </div>
    <p v-if="field.note" class="tw:mt-0 tw:mb-12 tw:text-[12px] tw:text-muted">{{ field.note }}</p>
  </div>
</template>
