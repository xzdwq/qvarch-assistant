<script setup lang="ts">
import FoldHead from '../../ui/FoldHead.vue'
import { useBlockFold } from '../../ui/blockFold'
import { computed, ref, watch } from 'vue'
import { tableVars } from '@nb/domain/tableVars'
import { doc } from '@nb/workspace/noteDocs'
import Icon from '@renderer/components/Icon.vue'
import { onReadonlyStart } from '@nb/ui/blockReadonly'
import MenuButton, { type MenuItem } from '@renderer/components/MenuButton.vue'
import { CHART_TYPES, chartMd, chartStatOf, chartTypeOf, parseChart, type ChartModel, type DataTable } from './model'
import { chartData, labelsFromHeads } from './modelStats'
import { dayReader } from './modelTimeline'
import { dateFormatsKnown } from '@renderer/lib/dateFormats'
import { drawChart } from './modelDraw'
import ChartSvg from './ChartSvg.vue'
import ChartSettings from './ChartSettings.vue'
import ChartDataEditor from './ChartDataEditor.vue'

/**
 * A chart of the notebook (```chart): of its own table or of a table of the note (read live), drawn as its type asks
 * (modelDraw) from what its analysis takes of the table (modelStats) — the cells need not be numbers. «Данные» —
 * where the data comes from, the analysis and its columns, the own table to edit.
 */
const props = defineProps<{ src: string; path?: string; autofocus?: boolean; onChange?: (src: string) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const m = ref<ChartModel>(parseChart(props.src))
let mine = props.src
watch(
  () => props.src,
  (s) => {
    if (s === mine) return
    mine = s
    m.value = parseChart(s)
  },
)
let timer: ReturnType<typeof setTimeout> | undefined
function save(now = false): void {
  clearTimeout(timer)
  timer = undefined
  const go = () => {
    timer = undefined
    const md = chartMd(m.value)
    if (md === mine) return
    mine = md
    props.onChange?.(md)
  }
  if (now) go()
  else timer = setTimeout(go, 300)
}
onReadonlyStart(() => timer && save(true))
const editing = ref(!!props.autofocus)

// ---------- the data: the own table, or the note's table it names ----------
/** The note's tables (read only while one is named or the settings are open). */
const noteTables = computed(() => (props.path && (m.value.source || editing.value) ? tableVars(doc(props.path).text).filter((v) => !v.clash) : []))
const sourceTable = computed(() => noteTables.value.find((v) => v.name === m.value.source)?.table)
const table = computed<DataTable>(() => (m.value.source ? (sourceTable.value ?? { head: [], rows: [] }) : m.value))
/** Dates read in every format the date component knows (the person's own too). */
const days = computed(() => dayReader(dateFormatsKnown.value))
const data = computed(() => chartData(table.value, m.value, days.value))
const chartType = computed(() => chartTypeOf(m.value.type))
const scene = computed(() => drawChart(m.value.type, data.value, m.value.stacked && chartType.value.stackable))
const drawn = computed(() => scene.value.rects.length + scene.value.shapes.length + scene.value.dots.length > 0)
/** Why nothing is drawn. */
const emptyText = computed(() =>
  m.value.source && !sourceTable.value
    ? `Таблицы «${m.value.source}» в заметке нет — её переименовали или удалили`
    : !table.value.rows.length
      ? 'В таблице нет строк'
      : chartStatOf(m.value.stat).empty,
)
/** The labels resolve to the heads (as «Подписи» chose — «Авто» by the first column). */
const heads = computed(() => labelsFromHeads(table.value, m.value))
function patch(p: Partial<ChartModel>): void {
  Object.assign(m.value, p)
  save(true)
}
const typeItems = computed<MenuItem[]>(() => CHART_TYPES.map((t) => ({ label: t.title, title: t.hint, run: () => patch({ type: t.id }) })))

// ---------- the own table edited ----------
const own = {
  cell: (r: number, c: number, v: string) => {
    if (r === -1) m.value.head[c] = v
    else m.value.rows[r][c] = v
    save()
  },
  addRow: () => patch({ rows: [...m.value.rows, Array(m.value.head.length).fill('')] }),
  addColumn: () => patch({ head: [...m.value.head, `Столбец ${m.value.head.length + 1}`], rows: m.value.rows.map((r) => [...r, '']) }),
  delRow: (i: number) => patch({ rows: m.value.rows.filter((_, j) => j !== i) }),
  delColumn: (c: number) => m.value.head.length > 2 && patch({ head: m.value.head.filter((_, j) => j !== c), rows: m.value.rows.map((r) => r.filter((_, j) => j !== c)) }),
}
const hover = ref('')
</script>

<template>
  <div class="bc tw:flex tw:flex-col tw:gap-6 tw:min-w-0 tw:py-10 tw:px-12 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel tw:[contain:inline-size]">
    <div class="tw:flex tw:items-center tw:gap-10 tw:min-w-0 tw:whitespace-nowrap">
      <FoldHead icon="chart" kind="График" :fold="fold" />
      <input v-model="m.title" class="tw:flex-1 tw:min-w-60 tw:h-28 tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:text-text-hi tw:[font:inherit] tw:[&&]:font-semibold tw:outline-none" placeholder="Название графика" spellcheck="false" @input="save()" @blur="save(true)" />
      <MenuButton btn-class="nb-edit" :label="chartType.title" icon="chart" :items="typeItems" :width="230" :title="chartType.hint" />
      <label v-if="chartType.stackable" class="tw:inline-flex tw:items-center tw:gap-5 tw:text-text-2 tw:text-[12px]" title="Ряды друг на друге"><input :checked="m.stacked" type="checkbox" @change="patch({ stacked: ($event.target as HTMLInputElement).checked })" />Накоплением</label>
      <button class="nb-edit tw:inline-flex tw:flex-none tw:items-center tw:gap-5 tw:h-24 tw:py-0 tw:px-9 tw:border tw:border-border-2 tw:rounded-[12px] tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:[&.on]:border-accent tw:[&.on]:text-accent-fg tw:hover:bg-hover" :class="{ on: editing }" title="Откуда данные, что из них показать, своя таблица" @mousedown.prevent @click="editing = !editing"><Icon name="table" :size="13" />Данные</button>
    </div>
    <template v-if="!fold || fold.open">
      <ChartSvg v-if="drawn" :scene="scene" @tip="(t) => (hover = t)" />
      <div v-else class="tw:py-24 tw:px-12 tw:text-muted tw:text-[12.5px] tw:text-center">{{ emptyText }}</div>
      <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-14 tw:gap-y-2 tw:min-h-18 tw:text-text-2 tw:text-[12px]">
        <span v-for="l in scene.legend" :key="l.name" class="tw:whitespace-nowrap"><i class="tw:inline-block tw:w-10 tw:h-10 tw:mr-6 tw:rounded-[2px] tw:[vertical-align:-1px]" :style="{ background: l.color }"></i>{{ l.name }}</span>
        <span class="tw:flex-1"></span>
        <span v-if="hover" class="tw:text-text-hi tw:font-data">{{ hover }}</span>
      </div>
      <div v-if="editing" class="tw:flex tw:flex-col tw:gap-10 tw:min-w-0 tw:pt-8 tw:border-t tw:border-t-border">
        <ChartSettings :m="m" :tables="noteTables.map((v) => v.name)" :columns="table.head" :heads="heads" @patch="patch" />
        <ChartDataEditor v-if="!m.source" :table="m" @cell="own.cell" @commit="save(true)" @add-row="own.addRow" @add-column="own.addColumn" @del-row="own.delRow" @del-column="own.delColumn" />
      </div>
    </template>
  </div>
</template>
