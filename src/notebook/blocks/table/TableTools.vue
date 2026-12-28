<script setup lang="ts">
import FoldHead from '../../ui/FoldHead.vue'
import { useBlockFold } from '../../ui/blockFold'
import { useBlockReadonly } from '../../ui/blockReadonly'
import { computed, ref, toRef } from 'vue'
import { summary } from '@nb/domain/values'
import MenuButton, { type MenuItem } from '@renderer/components/MenuButton.vue'
import type { TableFileFormat } from '@shared/tableData'
import { IMPORT_SOURCE_DEFS, IMPORT_SOURCES, type ImportSourceId } from './import/importSources'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import Icon from '@renderer/components/Icon.vue'
import { rowsExportItems } from '@renderer/lib/grid'
import { boardColumns, COLUMN_TYPE_INFO, setStampColumn, STAMP_TYPES, stampColumn, tableText, type BoardBy, type TableModel } from './model'
import VarNameField from '@nb/ui/VarNameField.vue'
import { useTableSource } from './useTableSource'
import type { useTableVar } from './useTableVar'

type TableVarState = ReturnType<typeof useTableVar>

/**
 * The line over a note's table: its variable in the note (its name, renamed here), its type (its own data, or «Из
 * переменной» — the value's path, its state, «Отделить») and one menu for the rest: how it is shown (a table, a board,
 * JSON), scrolled inside, the text wrapped, its rows' dates; copied / saved as Excel or CSV, filled from a file.
 */
const props = defineProps<{ table: TableModel; path?: string; line?: number; tableVar: TableVarState }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const readonly = useBlockReadonly()
const emit = defineEmits<{ commit: []; import: [source: ImportSourceId]; board: [by: BoardBy | undefined] }>()
const asJson = defineModel<boolean>('asJson', { required: true })
const t = toRef(props, 'table')
const commit = () => emit('commit')
const tv = props.tableVar
const { source, edited, stale, fill, asking, fromDraft, setFrom, detach, varNames } = useTableSource(t, commit, () => ({ path: props.path, line: props.line }), () => tv.name.value)
const nameTitle = computed(() =>
  tv.clash.value
    ? `Имя ${tv.name.value} занято ${tv.clash.value === 'block' ? 'другим блоком' : 'таблицей выше'} — таблица не видна в заметке как переменная; переименуйте`
    : `Переменная таблицы: строки как объекты по заголовку. В коде — ${tv.name.value}, в шаблонах — {{${tv.name.value}}}. Нажмите, чтобы переименовать`,
)

/** How tall a table scrolled inside is at first. */
const SCROLL_H = 420
/** An edit of the table's look by a menu item. */
const edit = (fn: (table: TableModel) => void) => () => (fn(t.value), commit())
// ---------- how it is shown ----------
/** The board shown last: «Доска» opens it again. */
const lastBoard = ref<BoardBy>('columns')
function showAs(board: BoardBy | undefined): void {
  asJson.value = false
  if (t.value.board !== undefined) lastBoard.value = t.value.board
  if (t.value.board !== board) emit('board', board)
}
const viewItems = computed<MenuItem[]>(() => [
    { label: 'Таблица', icon: 'table', on: !asJson.value && t.value.board === undefined, run: () => showAs(undefined) },
    { label: 'Доска', icon: 'columns', on: !asJson.value && t.value.board !== undefined, title: 'Столбцы таблицы — колонки, ячейки — карточки; по значениям одного столбца — кнопкой рядом', run: () => showAs(t.value.board ?? lastBoard.value) },
    { label: 'JSON', icon: 'braces', title: 'Строки как JSON: заголовки — ключи', on: asJson.value, run: () => (asJson.value = true) },
])
/** What the board is made by, chosen over it. */
const columnName = (c: number) => t.value.head[c] || 'Без названия'
const boardName = computed(() => (typeof t.value.board === 'number' ? `По «${columnName(t.value.board)}»` : 'По столбцам'))
const boardItems = computed<MenuItem[]>(() => [
  { label: 'По столбцам таблицы', icon: 'columns', title: 'Колонки — столбцы, карточки — их заполненные ячейки', on: t.value.board === 'columns', run: () => showAs('columns') },
  ...boardColumns(t.value).map((c, i) => ({ label: `По значениям «${columnName(c)}»`, icon: 'tag', separated: !i, title: 'Колонки — значения этого столбца, карточки — строки', on: c === t.value.board, run: () => showAs(c) })),
])
const lookItems = computed<MenuItem[]>(() => [
  { label: 'Прокрутка внутри', icon: 'ruler', separated: true, title: 'Высота ограничена, шапка всегда на виду; высота меняется за нижний край', on: !!t.value.height, run: edit((x) => (x.height = x.height ? undefined : SCROLL_H)) },
  { label: 'Переносить текст', icon: 'rows', title: 'Иначе — в одну строку, длинный с «…» (копируется целиком)', on: !!t.value.wrap, run: edit((x) => (x.wrap = !x.wrap || undefined)) },
])
const stampItems = computed<MenuItem[]>(() =>
  STAMP_TYPES.map((type, i) => {
    const on = stampColumn(t.value, type) !== undefined
    const { title, icon } = COLUMN_TYPE_INFO[type]
    return { label: `Столбец «${title}»`, icon, separated: !i, title: on ? 'Убрать столбец вместе с его датами' : 'Дата и время строки, заполняются сами', on, run: edit((x) => setStampColumn(x, type, !on)) }
  }),
)
const exported = ref('')
async function exportAs(format: TableFileFormat): Promise<void> {
  exported.value = ''
  const file = await window.qa.tableFile('exportRows', { format, name: t.value.from ?? 'Таблица', columns: t.value.head.map((name) => ({ name })), rows: t.value.rows.map((r) => [...r]) })
  if (file) exported.value = `Сохранено: ${file}`
}
/** The table's file menu: copied / saved as Excel or CSV — and filled from a file or the clipboard. */
const fileItems = computed<MenuItem[]>(() => [
  ...rowsExportItems(() => navigator.clipboard.writeText(tableText(t.value)), exportAs),
  ...(readonly.value ? [] : IMPORT_SOURCES).map((id) => ({ ...IMPORT_SOURCE_DEFS[id], run: () => emit('import', id) })),
])
const menuItems = computed<MenuItem[]>(() => [...viewItems.value, ...lookItems.value, ...(readonly.value ? [] : stampItems.value), ...fileItems.value.map((x, i) => ({ ...x, separated: !i }))])
</script>

<template>
  <div class="bt-tools tw:relative tw:z-4 tw:flex tw:flex-wrap tw:items-center tw:gap-6 tw:min-w-0 tw:text-muted tw:text-[12px] tw:whitespace-nowrap" @mousedown.prevent>
    <FoldHead icon="table" kind="Таблица" :fold="fold" />
    <VarNameField v-model="tv.draft.value" :bad="!!(tv.clash.value || tv.error.value)" :title="tv.error.value || nameTitle" @commit="tv.rename(commit)" @cancel="tv.revert" @mousedown.stop />
    <span class="nb-edit seg tw:inline-flex tw:flex-none tw:border tw:border-border-2 tw:rounded-[6px] tw:overflow-hidden" title="Тип таблицы">
      <button class="tw:h-22 tw:py-0 tw:px-7 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: !table.from && !asking }" title="Обычная таблица: данные — свои" @click="detach">Обычная</button>
      <button class="tw:h-22 tw:py-0 tw:px-7 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: !!table.from || asking }" title="Заполняется из переменной заметки (строки запроса, список из ответа, результат кода); правьте как обычную, «Отделить» — оставить данные себе" @click="((asking = true), (fromDraft = table.from ?? varNames[0] ?? ''))">Из переменной</button>
    </span>
    <label v-if="asking || table.from" class="bt-var tw:inline-flex tw:items-center tw:h-24 tw:min-w-0 tw:py-0 tw:px-6 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-bg tw:text-dim tw:font-data" :title="source?.ok ? summary(source.value) : ''" @mousedown.stop>
      <span>{{ '{' }}{{ '{' }}</span><SuggestInput v-model="fromDraft" :options="varNames" placeholder="rows или resp.body.data" @commit="setFrom" @cancel="((asking = false), (fromDraft = table.from ?? ''))" /><span>{{ '}' }}{{ '}' }}</span>
    </label>
    <template v-if="table.from">
      <span v-if="!source?.ok" class="warn tw:text-warn-fg">нет значения — выполните блок, который его даёт</span>
      <button v-else-if="stale" class="nb-edit pill warn tw:text-warn-fg tw:inline-flex tw:items-center tw:gap-4 tw:h-22 tw:py-0 tw:px-8 tw:border tw:border-current tw:rounded-[11px] tw:bg-transparent tw:text-[11.5px]" title="Значение переменной изменилось, а таблицу правили — заполнить заново (правки пропадут)" @click="fill"><Icon name="refresh" :size="12" />Обновить</button>
      <span v-else-if="edited" class="muted tw:text-muted" title="Таблицу правили: при изменении переменной спрошу, обновлять ли">изменена</span>
      <button class="nb-edit ib tw:inline-grid tw:flex-none tw:place-items-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Отделить от переменной: таблица остаётся со своими данными" @click="detach"><Icon name="scissors" :size="13" /></button>
    </template>
    <MenuButton v-if="table.board !== undefined && !asJson && !readonly" :label="boardName" icon="columns" title="Что считать колонками доски: столбцы таблицы или значения одного из них" :width="260" :items="boardItems" btn-class="tw:max-w-180 tw:overflow-hidden" />
    <MenuButton icon="more" title="Вид: таблица, доска, JSON, прокрутка, перенос; скопировать, сохранить, импортировать" :width="250" :items="menuItems" />
    <span v-if="exported" class="muted ex tw:text-muted tw:min-w-0 tw:overflow-hidden tw:text-ellipsis" :title="exported">{{ exported }}</span>
  </div>
</template>

<style scoped src="./TableTools.css"></style>
