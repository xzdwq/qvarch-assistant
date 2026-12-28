<script setup lang="ts">
import { ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { besidePlace, openWhile } from '@renderer/lib/usePopover'
import { boardColumns, COLUMN_TYPE_INFO, columnType, columnVAlign, groupColumns, groupOf, isHiddenColumn, isStampColumn, mergeAt, PICKED_TYPES, ungroup, wrapGroup, TOTAL_DEFS, TOTAL_KINDS, totalAt, VALIGNS, type Align, type ColumnType, type TableModel, type TotalKind, type VAlign } from './model'
import { useTableScreen } from './tableScreen'

/**
 * A column's ▾ menu (insert, move, group, align, sort, its total — a sum, an average…, hide, delete) and a row's handle menu (insert, delete): over everything,
 * kept by the button it opened from (the page scrolled), closed when that is out of sight or on a click elsewhere.
 */
const props = defineProps<{ table: TableModel }>()
const { drag, save } = useTableScreen()
const emit = defineEmits<{
  addCol: [at: number, beside: number]
  delCol: [at: number]
  addRow: [at: number]
  delRow: [at: number]
  align: [c: number, a: Align]
  valign: [c: number, v: VAlign]
  hide: [c: number]
  sort: [c: number, dir: 1 | -1]
  total: [c: number, kind: TotalKind]
  type: [c: number, type: ColumnType]
  board: [c: number]
}>()

const ALIGN_LOOK = [
  { id: 'left', sign: '⇤', title: 'По левому краю' },
  { id: 'center', sign: '↔', title: 'По центру' },
  { id: 'right', sign: '⇥', title: 'По правому краю' },
] as const
const VALIGN_LOOK: Record<VAlign, { sign: string; title: string }> = {
  top: { sign: '⤒', title: 'По верхнему краю' },
  middle: { sign: '↕', title: 'По середине высоты' },
  bottom: { sign: '⤓', title: 'По нижнему краю' },
}
const menu = ref<{ kind: 'col' | 'row'; i: number }>()
const menuOpen = openWhile(menu)
/** The button the menu opened from (the menu stays by it). */
const menuAnchor = ref<HTMLElement>()
const MENU_W = 250
const menuPlace = besidePlace(MENU_W, 400)
/** Opened by a column's ▾ or a row's handle; the same one again — closed. */
function open(kind: 'col' | 'row', i: number, e: MouseEvent): void {
  if (menu.value?.kind === kind && menu.value.i === i) return void (menu.value = undefined)
  menuAnchor.value = e.currentTarget as HTMLElement
  menu.value = { kind, i }
}
/** The action done, the menu closed. */
function act(fn: () => void): void {
  fn()
  menu.value = undefined
}
/** The last column under this one's head (a merged head covers several). */
const lastCol = (c: number) => c + (mergeAt(props.table, -1, c)?.cs ?? 1) - 1
// ---------- the column's groups ----------
const NEW_GROUP = 'Группа'
const groupName = (g: number) => props.table.groups?.[g].title || 'Без названия'
function putInGroup(c: number): void {
  groupColumns(props.table, c, lastCol(c), NEW_GROUP)
  save(true)
}
function editGroup(fn: (t: TableModel) => void): void {
  fn(props.table)
  save(true)
}
defineExpose({ open })
</script>

<template>
  <Popover v-model:open="menuOpen" :anchor="menuAnchor" :place="menuPlace" class="bt-menu tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop" :style="{ width: `${MENU_W}px` }">
    <template v-if="menu">
      <template v-if="menu.kind === 'col'">
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" @click="act(() => emit('addCol', menu!.i, menu!.i))"><Icon name="chevronLeft" :size="13" />Вставить слева</button>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" @click="act(() => emit('addCol', lastCol(menu!.i) + 1, lastCol(menu!.i)))"><Icon name="chevronRight" :size="13" />Вставить справа</button>
        <div class="tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]" title="Столбец можно и перетащить за заголовок">
          <span class="tw:flex-1">Переместить</span>
          <button class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Влево" :disabled="!drag.canStep({ kind: 'col', c: menu.i }, -1)" @click="act(() => drag.step({ kind: 'col', c: menu!.i }, -1))"><Icon name="arrowLeft" :size="13" /></button>
          <button class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Вправо" :disabled="!drag.canStep({ kind: 'col', c: menu.i }, 1)" @click="act(() => drag.step({ kind: 'col', c: menu!.i }, 1))"><Icon name="arrowRight" :size="13" /></button>
        </div>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover" title="Общий заголовок над столбцом; другие столбцы перетаскиваются в группу за заголовок" @click="act(() => putInGroup(menu!.i))"><Icon name="layers" :size="13" />Новая группа над столбцом</button>
        <div v-if="groupOf(table, menu.i) !== undefined" class="tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]">
          <span class="tw:flex-1 tw:min-w-0 tw:truncate" :title="groupName(groupOf(table, menu.i)!)">Группа «{{ groupName(groupOf(table, menu.i)!) }}»</span>
          <button class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Вынести столбец из группы" @click="act(() => drag.leaveGroup(menu!.i, groupOf(table, menu!.i)!))"><Icon name="external" :size="13" /></button>
          <button class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Ещё один общий заголовок над этой группой" @click="act(() => editGroup((t) => wrapGroup(t, groupOf(t, menu!.i)!, NEW_GROUP)))"><Icon name="layers" :size="13" /></button>
          <button class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Разгруппировать: общий заголовок убирается, столбцы остаются" @click="act(() => editGroup((t) => ungroup(t, groupOf(t, menu!.i)!)))"><Icon name="collapse" :size="13" /></button>
        </div>
        <hr class="tw:my-4 tw:mx-0 tw:border-0 tw:[&&]:border-t tw:[&&]:border-t-border" />
        <div v-if="!isStampColumn(table, menu.i)" class="tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]" :title="`Тип: ${COLUMN_TYPE_INFO[columnType(table, menu.i)].title}`">
          <span class="tw:flex-1">Тип</span>
          <button v-for="k in PICKED_TYPES" :key="k" class="tw:flex tw:items-center tw:justify-center tw:w-24 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:hover:enabled:bg-hover tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: columnType(table, menu.i) === k }" :title="COLUMN_TYPE_INFO[k].title" @click="act(() => emit('type', menu!.i, k))"><Icon :name="COLUMN_TYPE_INFO[k].icon" :size="13" /></button>
        </div>
        <button v-if="boardColumns(table).includes(menu.i)" class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover" @click="act(() => emit('board', menu!.i))"><Icon name="columns" :size="13" />Доска по значениям столбца</button>
        <div class="bt-al tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]">
          <span class="tw:flex-1">Выравнивание</span>
          <button v-for="a in ALIGN_LOOK" :key="a.id" class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:hover:enabled:bg-hover tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: (table.align[menu.i] ?? 'left') === a.id }" :title="a.title" @click="act(() => emit('align', menu!.i, a.id === 'left' ? undefined : a.id))">{{ a.sign }}</button>
        </div>
        <div class="tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]">
          <span class="tw:flex-1">По высоте</span>
          <button v-for="v in VALIGNS" :key="v" class="tw:flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:hover:enabled:bg-hover tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: columnVAlign(table, menu.i) === v }" :title="VALIGN_LOOK[v].title" @click="act(() => emit('valign', menu!.i, v))">{{ VALIGN_LOOK[v].sign }}</button>
        </div>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" :title="table.merges?.length ? 'Объединённые строки остаются вместе: сортируются группами и внутри группы' : undefined" @click="act(() => emit('sort', menu!.i, 1))"><Icon name="sort" :size="13" />Сортировать по возрастанию</button>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" :title="table.merges?.length ? 'Объединённые строки остаются вместе: сортируются группами и внутри группы' : undefined" @click="act(() => emit('sort', menu!.i, -1))"><Icon name="sort" :size="13" />Сортировать по убыванию</button>
        <div class="bt-tot tw:flex tw:items-center tw:gap-2 tw:py-2 tw:px-8 tw:text-text-2 tw:text-[12px]" title="Итог под столбцом: нажмите ещё раз — убрать">
          <span class="tw:flex-1">Итог</span>
          <button v-for="k in TOTAL_KINDS" :key="k" class="tw:flex tw:items-center tw:justify-center tw:min-w-28 tw:h-26 tw:py-0 tw:px-4 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:font-data tw:text-[11.5px] tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: totalAt(table, menu.i)?.kind === k }" :title="TOTAL_DEFS[k].label" @click="act(() => emit('total', menu!.i, k))">{{ TOTAL_DEFS[k].sign }}</button>
        </div>
        <hr class="tw:my-4 tw:mx-0 tw:border-0 tw:[&&]:border-t tw:[&&]:border-t-border" />
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover" title="Значения — точками на экране и скрыты от ИИ; справа — кнопка копирования" @click="act(() => emit('hide', menu!.i))"><Icon :name="isHiddenColumn(table, menu.i) ? 'eye' : 'eyeOff'" :size="13" />{{ isHiddenColumn(table, menu.i) ? 'Показать столбец' : 'Скрыть столбец' }}</button>
        <button class="danger tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:text-down-fg tw:disabled:opacity-40" :disabled="table.head.length <= 1" @click="act(() => emit('delCol', menu!.i))"><Icon name="trash" :size="13" />Удалить столбец</button>
      </template>
      <template v-else>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" @click="act(() => emit('addRow', menu!.i))"><Icon name="chevronDown" :size="13" style="transform: rotate(180deg)" />Вставить выше</button>
        <button class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-40" @click="act(() => emit('addRow', menu!.i + 1))"><Icon name="chevronDown" :size="13" />Вставить ниже</button>
        <hr class="tw:my-4 tw:mx-0 tw:border-0 tw:[&&]:border-t tw:[&&]:border-t-border" />
        <button class="danger tw:flex tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:text-down-fg tw:disabled:opacity-40" @click="act(() => emit('delRow', menu!.i))"><Icon name="trash" :size="13" />Удалить строку</button>
      </template>
    </template>
  </Popover>
</template>
