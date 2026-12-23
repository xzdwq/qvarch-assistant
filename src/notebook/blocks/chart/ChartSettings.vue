<script setup lang="ts">
/**
 * Where the chart's data comes from and what of it is shown: its own table or a table of the note; the analysis
 * (as is, counts, words, groups, dates…) and the columns it asks for — only what the analysis asks.
 */
import { computed } from 'vue'
import MenuButton, { type MenuItem } from '@renderer/components/MenuButton.vue'
import { CHART_AGGS, CHART_LABELS, CHART_STATS, chartStatOf, statAsks, type ChartModel } from './model'
import type { StatParam } from './modelKinds'

/** `heads` — the labels resolve to the heads: no column of labels then («Колонка» hidden where it would be one). */
const props = defineProps<{ m: ChartModel; tables: string[]; columns: string[]; heads: boolean }>()
const emit = defineEmits<{ patch: [p: Partial<ChartModel>] }>()

const sourceItems = computed<MenuItem[]>(() => [
  { label: 'Свои данные', title: 'Таблица самого графика', run: () => emit('patch', { source: '' }) },
  ...props.tables.map((t, i) => ({ label: `Таблица «${t}»`, icon: 'table', separated: i === 0, run: () => emit('patch', { source: t }) })),
])
const statItems = computed<MenuItem[]>(() => CHART_STATS.map((s) => ({ label: s.title, title: s.hint, run: () => emit('patch', { stat: s.id }) })))
const aggItems = computed<MenuItem[]>(() => CHART_AGGS.map((a) => ({ label: a.title, run: () => emit('patch', { agg: a.id }) })))
const labelItems = computed<MenuItem[]>(() => CHART_LABELS.map((l) => ({ label: l.title, title: l.hint, run: () => emit('patch', { labels: l.id }) })))
const labelsNow = computed(() => CHART_LABELS.find((l) => l.id === props.m.labels) ?? CHART_LABELS[0])
/** «Авто» told with what it resolved to. */
const labelsTitle = computed(() => (props.m.labels === 'auto' ? `Авто · ${props.heads ? 'заголовки' : 'столбец'}` : labelsNow.value.title))
/** A setting shown: the analysis asks it, and it is not the column of labels while the heads are the labels. */
const shows = (p: StatParam) => asks(p) && !(p === 'by' && asks('labels') && props.heads)
/** A column picked for a setting (or none — as the analysis takes it). */
const columnItems = (key: 'by' | 'value' | 'split', auto: string): MenuItem[] => [
  { label: auto, run: () => emit('patch', { [key]: '' }) },
  ...props.columns.map((c, i) => ({ label: c || `Столбец ${i + 1}`, separated: i === 0, run: () => emit('patch', { [key]: c }) })),
]
/** The column settings: their names, what «none» means, what each is for. */
const COLUMN_SETTINGS = [
  { key: 'by', title: 'Колонка', auto: 'авто', hint: 'Подписи, группы, даты или текст для слов (авто — подходящая по содержимому)' },
  { key: 'value', title: 'Числа', auto: 'все столбцы с числами', hint: 'Столбец чисел (суммы, средние, распределение)' },
  { key: 'split', title: 'Разбивка', auto: 'авто', hint: 'Вторая группировка: её значения — ряды (авто — другая текстовая с повторами)' },
] as const satisfies ReadonlyArray<{ key: StatParam & ('by' | 'value' | 'split'); title: string; auto: string; hint: string }>
const asks = (p: StatParam) => statAsks(props.m.stat, p)
function setNumber(key: 'top' | 'window', e: Event): void {
  const v = Number((e.target as HTMLInputElement).value)
  emit('patch', { [key]: Number.isInteger(v) && v > 0 ? v : key === 'window' ? 3 : 0 })
}
const label = 'tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap'
const numCls = 'tw:w-52 tw:h-24 tw:px-6 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:text-text tw:font-data tw:text-[12px] tw:outline-none tw:focus:border-accent-line'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6 tw:min-w-0">
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-12 tw:gap-y-6 tw:min-w-0">
      <span class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Данные</span><MenuButton :label="m.source ? `Таблица «${m.source}»` : 'Свои данные'" icon="table" :items="sourceItems" :width="240" title="Откуда данные: своя таблица графика или таблица этой заметки" /></span>
      <span class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Анализ</span><MenuButton :label="chartStatOf(m.stat).title" :items="statItems" :width="260" :title="chartStatOf(m.stat).hint" /></span>
      <span v-if="asks('labels')" class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Подписи</span><MenuButton :label="labelsTitle":items="labelItems" :width="200" :title="labelsNow.hint" /></span>
      <template v-for="s in COLUMN_SETTINGS" :key="s.key">
        <span v-if="shows(s.key)"class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">{{ s.title }}</span><MenuButton :label="m[s.key] || s.auto" :items="columnItems(s.key, s.auto)" :width="220" :title="s.hint" /></span>
      </template>
      <span v-if="asks('agg')" class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Считать</span><MenuButton :label="CHART_AGGS.find((a) => a.id === m.agg)?.title" :items="aggItems" :width="160" /></span>
      <label v-if="asks('top')" class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Показать</span><input type="number" min="1" :class="numCls" :value="m.top || ''" :placeholder="String(chartStatOf(m.stat).top || 'все')" title="Сколько самых частых показать; остальные — «Другие»" @change="setNumber('top', $event)" /></label>
      <label v-if="asks('window')" class="tw:inline-flex tw:items-center tw:gap-6"><span :class="label">Окно</span><input type="number" min="1" :class="numCls" :value="m.window" title="Сколько последних строк усреднять" @change="setNumber('window', $event)" /></label>
    </div>
    <div class="tw:text-dim tw:text-[11.5px]">{{ chartStatOf(m.stat).hint }}</div>
  </div>
</template>
