<script setup lang="ts">
/**
 * The chart's own table edited: its head (the first column — the labels, the others — the series), its rows; a
 * column or a row added or taken away. Any cell may be a text: the analysis decides what is drawn of it.
 */
import Icon from '@renderer/components/Icon.vue'
import { num, type DataTable } from './model'

defineProps<{ table: DataTable }>()
const emit = defineEmits<{ cell: [r: number, c: number, v: string]; commit: []; addRow: []; addColumn: []; delRow: [r: number]; delColumn: [c: number] }>()
const cellCls = 'tw:w-110 tw:h-28 tw:py-0 tw:px-8 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-text tw:[font:inherit] tw:outline-none tw:focus:[box-shadow:inset_0_0_0_2px_rgb(var(--accent-rgb)/0.7)]'
const iconBtn = 'tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:ml-4 tw:p-0 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:items-start tw:gap-6 tw:min-w-0 tw:max-w-full tw:overflow-x-auto">
    <table class="tw:border-collapse tw:text-[12.5px]">
      <thead>
        <tr>
          <th v-for="(h, c) in table.head" :key="c" class="tw:group tw:relative tw:p-0 tw:border tw:border-border">
            <input :class="cellCls" class="tw:[&&]:font-semibold tw:text-text-hi" :value="h" spellcheck="false" @input="emit('cell', -1, c, ($event.target as HTMLInputElement).value)" @blur="emit('commit')" />
            <button v-if="c > 0 && table.head.length > 2" :class="iconBtn" class="tw:absolute tw:top-3 tw:right-2 tw:opacity-0 tw:group-hover:opacity-100" title="Убрать столбец" @mousedown.prevent @click="emit('delColumn', c)"><Icon name="x" :size="11" /></button>
          </th>
          <th class="tw:p-0 tw:border-0"><button :class="iconBtn" title="Добавить столбец" @mousedown.prevent @click="emit('addColumn')"><Icon name="plus" :size="12" /></button></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(r, ri) in table.rows" :key="ri">
          <td v-for="(c, ci) in r" :key="ci" class="tw:p-0 tw:border tw:border-border">
            <input :class="[cellCls, { 'tw:font-data tw:text-right': ci > 0 && Number.isFinite(num(c)) }]" :value="c" spellcheck="false" @input="emit('cell', ri, ci, ($event.target as HTMLInputElement).value)" @blur="emit('commit')" />
          </td>
          <td class="tw:p-0 tw:border-0"><button :class="iconBtn" title="Удалить строку" @mousedown.prevent @click="emit('delRow', ri)"><Icon name="x" :size="11" /></button></td>
        </tr>
      </tbody>
    </table>
    <button class="tw:inline-flex tw:items-center tw:gap-5 tw:h-26 tw:py-0 tw:px-9 tw:border tw:border-dashed tw:border-border-2 tw:rounded-[6px] tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:hover:bg-hover tw:hover:text-text" @mousedown.prevent @click="emit('addRow')"><Icon name="plus" :size="12" />Строка</button>
  </div>
</template>
