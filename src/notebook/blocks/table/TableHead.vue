<script setup lang="ts">
/**
 * A table's head: the columns' names (typed into; the ▾ — the column's menu; the «+» on the border — a column there; the
 * right edge — its width) under their groups' heads, any levels deep (a click — the group's name; a right click — its
 * menu; the right edge — the width of all its columns). A head dragged — the column, or the whole group, goes to
 * another place (useColumnDrag). In a table scrolled inside the head stays in sight.
 */
import { computed, nextTick, ref } from 'vue'
import ContextMenu from '@renderer/components/ContextMenu.vue'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import type { MenuItem } from '@renderer/components/MenuButton.vue'
import { headRows, isStampColumn, renameGroup, ungroup, wrapGroup, type HeadCell, type HeadPart } from './model'
import { useTableScreen } from './tableScreen'

const { view, readonly, save, editing, selection, widths, drag, openMenu } = useTableScreen()
const { isEdit, focusCell, setCell, onKey, blurCell, addCol } = editing
const rows = computed(() => headRows(view.value))
const last = (x: HeadCell) => x.c + x.cs === view.value.head.length
const cellClass = (x: HeadCell, row: number) => ({
  'tw:border-r tw:border-r-border': !last(x),
  'tw:rounded-tl-[7px]': row === 0 && x.c === 0,
  'tw:rounded-tr-[7px]': row === 0 && last(x),
  'tw:bg-panel-2': !drag.isDragged(x.c),
  'tw:bg-[color-mix(in_srgb,var(--accent)_18%,var(--panel-2))]': drag.isDragged(x.c),
})
const alignOf = (c: number) => ({ textAlign: view.value.align[c] ?? 'left' }) as const

/** A press on a head: maybe a drag (its field, buttons and edges have their own). */
function press(e: PointerEvent, part: HeadPart): void {
  if (readonly.value || (e.target as HTMLElement).closest('textarea, input, button, .bt-rz')) return
  drag.onDown(e, part)
}

// ---------- a group's name and menu ----------
const named = ref<number>()
const nameField = ref<HTMLInputElement[]>()
async function editName(group: number): Promise<void> {
  if (readonly.value) return
  named.value = group
  await nextTick()
  nameField.value?.[0]?.select()
}
function setName(group: number, title: string): void {
  if (named.value !== group) return
  named.value = undefined
  if (view.value.groups?.[group].title === title.trim()) return
  renameGroup(view.value, group, title.trim())
  save(true)
}
const menu = ref<{ x: number; y: number; group: number }>()
function onGroupMenu(e: MouseEvent, group: number): void {
  if (readonly.value) return
  e.preventDefault()
  menu.value = { x: e.clientX, y: e.clientY, group }
}
const menuItems = computed<MenuItem[]>(() => {
  const group = menu.value?.group
  if (group === undefined) return []
  const part: HeadPart = { kind: 'group', group }
  const edit = (fn: () => void) => () => (fn(), save(true))
  return [
    { label: 'Переименовать', icon: 'pencil', run: () => editName(group) },
    { label: 'Переместить влево', icon: 'arrowLeft', disabled: !drag.canStep(part, -1), run: () => drag.step(part, -1) },
    { label: 'Переместить вправо', icon: 'arrowRight', disabled: !drag.canStep(part, 1), run: () => drag.step(part, 1) },
    { label: 'Группа над этой', icon: 'layers', title: 'Ещё один общий заголовок — уровнем выше', separated: true, run: edit(() => wrapGroup(view.value, group, 'Группа')) },
    { label: 'Разгруппировать', icon: 'collapse', title: 'Общий заголовок убирается, столбцы остаются', run: edit(() => ungroup(view.value, group)) },
  ]
})
const EDGE = 'nb-edit bt-rz tw:absolute tw:z-2 tw:top-0 tw:-right-4 tw:bottom-0 tw:w-8 tw:cursor-col-resize tw:hover:not-active:[background:linear-gradient(90deg,transparent_3px,rgb(var(--accent-rgb)/0.8)_3px_5px,transparent_5px)] tw:active:[background:linear-gradient(90deg,transparent_3px,rgb(var(--accent-rgb)/0.8)_3px_5px,transparent_5px)]'
</script>

<template>
  <thead :class="{ 'tw:sticky tw:top-0 tw:z-5': view.height }">
    <tr v-for="(row, y) in rows" :key="y">
      <template v-for="x in row" :key="`${x.kind}:${x.c}`">
        <th v-if="x.kind === 'gap'" :rowspan="x.rs" class="tw:p-0 tw:border-b tw:border-b-border" :class="cellClass(x, y)"></th>
        <th
          v-else-if="x.kind === 'group'"
          :colspan="x.cs"
          :data-part="`group:${drag.originGroup(x.group)}`"
          :data-flip="`group:${drag.originGroup(x.group)}`"
          class="tw:group/g37 tw:relative tw:max-w-0 tw:p-0 tw:border-b tw:border-b-border tw:text-center"
          :class="[cellClass(x, y), { 'tw:cursor-grab': !readonly }]"
          @pointerdown="press($event, { kind: 'group', group: x.group })"
          @contextmenu="onGroupMenu($event, x.group)"
        >
          <span :class="EDGE" title="Потяните — ширина всех столбцов группы · двойной клик — по содержимому" @pointerdown="widths.dragWidth(x.c, x.cs, $event)" @dblclick="widths.autoWidth(x.c, x.cs)"></span>
          <span v-if="named !== x.group" class="nb-edit tw:absolute tw:top-0 tw:left-[50%] tw:w-28 tw:h-7 tw:-ml-14 tw:cursor-grab tw:opacity-0 tw:group-hover/g37:opacity-100 tw:before:block tw:before:w-20 tw:before:h-3 tw:before:mt-2 tw:before:mx-auto tw:before:rounded-[2px] tw:before:bg-border-3" title="Потяните — переставить группу со всеми столбцами"></span>
          <input
            v-if="named === x.group"
            ref="nameField"
            class="tw:block tw:w-full tw:h-[calc(1.45em+10px)] tw:py-0 tw:px-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-center tw:text-text-hi tw:[font-size:inherit] tw:font-[inherit] tw:[&&]:font-semibold tw:outline-none tw:focus:[box-shadow:inset_0_0_0_2px_rgb(var(--accent-rgb)/0.7)]"
            :value="view.groups![x.group].title"
            spellcheck="false"
            @keydown.enter.prevent="setName(x.group, ($event.target as HTMLInputElement).value)"
            @keydown.esc.prevent.stop="named = undefined"
            @blur="setName(x.group, ($event.target as HTMLInputElement).value)"
          />
          <div v-else class="tw:h-[calc(1.45em+10px)] tw:py-5 tw:px-10 tw:truncate tw:leading-[1.45] tw:text-text-2 tw:font-semibold" :title="`${view.groups![x.group].title}${readonly ? '' : '\nНажмите — переименовать · потяните — переставить группу со всеми столбцами: рядом с другим столбцом или группой, на общий заголовок — вынести из него · правый клик — меню'}`" @click="editName(x.group)">{{ view.groups![x.group].title || 'Без названия' }}</div>
        </th>
        <th
          v-else
          :rowspan="x.rs"
          :colspan="x.cs"
          :data-col="x.c"
          :data-part="`col:${drag.originCol(x.c)}`"
          :data-flip="`col:${drag.originCol(x.c)}`"
          class="tw:group/g36 tw:relative tw:min-w-90 tw:max-w-420 tw:group-[.fixed-cols]/g33:min-w-0 tw:group-[.fixed-cols]/g33:max-w-none tw:p-0 tw:border-b tw:border-b-border tw:align-bottom"
          :class="cellClass(x, y)"
          :style="alignOf(x.c)"
          @pointerdown="press($event, { kind: 'col', c: x.c })"
          @contextmenu="selection.onCellMenu($event, -1, x.c)"
        >
          <button class="nb-edit bt-plus col tw:absolute tw:z-3 tw:inline-flex tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border tw:border-border-2 tw:rounded-[50%] tw:bg-pop tw:text-text-2 tw:opacity-0 tw:[transition:opacity_0.1s] tw:-right-9 tw:group-hover/g36:opacity-100 tw:hover:border-accent tw:hover:bg-accent tw:hover:text-on-accent-btn" :class="view.height ? 'tw:top-0' : 'tw:-top-9'" title="Вставить столбец здесь" @mousedown.prevent @click="(addCol(x.c + x.cs, x.c + x.cs - 1), focusCell(-1, x.c + x.cs))"><Icon name="plus" :size="11" /></button>
          <span :class="EDGE" title="Потяните — ширина столбца · двойной клик — по содержимому" @pointerdown="widths.dragWidth(x.c, x.cs, $event)" @dblclick="widths.autoWidth(x.c, x.cs)"></span>
          <!-- (says it can be dragged: the whole head is the handle) -->
          <span class="nb-edit tw:absolute tw:top-0 tw:left-[50%] tw:w-28 tw:h-7 tw:-ml-14 tw:cursor-grab tw:opacity-0 tw:group-hover/g36:not-group-focus-within/g36:opacity-100 tw:before:block tw:before:w-20 tw:before:h-3 tw:before:mt-2 tw:before:mx-auto tw:before:rounded-[2px] tw:before:bg-border-3" title="Потяните — переставить столбец (на заголовок группы — рядом с ней, на столбец в группе — в группу)"></span>
          <textarea class="tw:block tw:w-full tw:min-h-0 tw:pt-7 tw:pr-26 tw:pb-7 tw:pl-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:[font-style:inherit] tw:[font-variant:inherit] tw:font-stretch-[inherit] tw:[font-size:inherit] tw:font-[inherit] tw:[&&]:leading-[1.45] tw:resize-none tw:field-sizing-content tw:outline-none tw:text-text-hi tw:[&&]:font-semibold tw:focus:[box-shadow:inset_0_0_0_2px_rgb(var(--accent-rgb)/0.7)]" v-if="isEdit(-1, x.c)" :data-rc="`-1:${x.c}`" :value="view.head[x.c]" rows="1" spellcheck="false" :style="alignOf(x.c)" @input="setCell(-1, x.c, ($event.target as HTMLTextAreaElement).value)" @keydown="onKey($event, -1, x.c)" @focus="selection.onFocusCell(-1, x.c)" @blur="blurCell($event, -1, x.c)"></textarea>
          <div v-else class="cv tw:min-h-[calc(1.45em+14px)] tw:max-w-420 tw:pt-7 tw:pr-26 tw:pb-7 tw:pl-10 tw:overflow-hidden tw:leading-[1.45] tw:text-ellipsis tw:whitespace-nowrap tw:cursor-text tw:[&.wrap]:whitespace-pre-wrap tw:[&.wrap]:[word-break:break-word] tw:group-[.fixed-cols]/g33:max-w-none tw:text-text-hi tw:font-semibold" :class="{ wrap: view.wrap }" :style="alignOf(x.c)" :title="!view.wrap && view.head[x.c].length > 24 ? view.head[x.c] : undefined" @click="focusCell(-1, x.c)">
            <Icon v-if="isStampColumn(view, x.c)" name="lock" :size="11" class="tw:mr-4 tw:text-muted tw:align-[-1px]" title="Заполняется само" /><Markdown v-if="view.head[x.c]" inline :text="view.head[x.c]" /><template v-else>&nbsp;</template>
          </div>
          <button class="nb-edit bt-cm tw:absolute tw:bottom-6 tw:right-4 tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-[4px] tw:bg-panel-3 tw:text-text-2 tw:opacity-0 tw:group-hover/g36:not-group-focus-within/g36:opacity-100 tw:group-focus-within/g36:opacity-100 tw:hover:bg-hover tw:hover:text-text tw:hover:enabled:border-border-3" title="Столбец: вставить, переместить, сгруппировать, выровнять, сортировать, скрыть, удалить" @mousedown.prevent @click="openMenu('col', x.c, $event)"><Icon name="chevronDown" :size="12" /></button>
        </th>
      </template>
    </tr>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" :items="menuItems" @close="menu = undefined" />
  </thead>
</template>
