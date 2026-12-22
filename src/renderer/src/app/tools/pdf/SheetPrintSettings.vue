<script setup lang="ts">
/**
 * A spreadsheet's print settings in the conversion: a print area that leaves filled cells out is said (and can be
 * ignored at once); the areas ignored or replaced per sheet, the sheets fitted to the width or to one page, the
 * orientation. An old book (XLS, ODS…) prints as set in it — said so.
 */
import { ORIENTATION_LABELS, ORIENTATIONS } from '@shared/pdfConvert/constants'
import Icon from '../../../components/Icon.vue'
import type { useConversion } from './useConversion'

const props = defineProps<{ c: ReturnType<typeof useConversion> }>()
const { options } = props.c
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-12 tw:text-[12.5px] tw:text-text-2">
    <div v-if="c.clipped.value.length && !options.ignorePrintArea" class="tw:flex tw:gap-8 tw:p-10 tw:rounded-r2 tw:border tw:border-warn/40 tw:bg-warn/10 tw:text-warn-fg">
      <Icon name="alertTriangle":size="14" class="tw:flex-none tw:mt-2" />
      <div class="tw:flex tw:flex-col tw:gap-4">
        <span v-for="s in c.clipped.value" :key="s.name">Лист «{{ s.name }}»: область печати {{ s.printArea }} не захватывает все заполненные ячейки ({{ s.usedRange }}) — в PDF попадёт не всё.</span>
        <button class="tw:self-start tw:p-0 tw:border-0 tw:bg-transparent tw:text-warn-fg tw:underline tw:text-[12.5px]" @click="options.ignorePrintArea = true">Не учитывать области печати</button>
      </div>
    </div>

    <template v-if="c.editable">
      <label class="tw:flex tw:items-center tw:gap-8"><input v-model="options.ignorePrintArea" type="checkbox" />Не учитывать области печати</label>
      <label class="tw:flex tw:items-center tw:gap-8"><input v-model="options.fitToWidth" type="checkbox" />Вписать по ширине страницы (A4)</label>
      <label class="tw:flex tw:items-center tw:gap-8"><input v-model="options.singlePageSheets" type="checkbox" />Каждый лист — на одну страницу</label>
      <div class="tw:flex tw:items-center tw:gap-8 tw:whitespace-nowrap">
        Ориентация
        <span class="seg tw:inline-flex tw:border tw:border-border-2 tw:rounded-r2 tw:overflow-hidden">
          <button v-for="o in ORIENTATIONS" :key="o" class="tw:h-26 tw:py-0 tw:px-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[12px] tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2 tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: options.orientation === o }" @click="options.orientation = o">{{ ORIENTATION_LABELS[o] }}</button>
        </span>
      </div>

      <table v-if="c.sheets.value.length && !options.ignorePrintArea" class="tw:w-full tw:border-collapse tw:text-[12px]">
        <thead>
          <tr class="tw:text-left tw:text-muted">
            <th class="tw:py-4 tw:pr-8 tw:font-normal">Лист</th>
            <th class="tw:py-4 tw:pr-8 tw:font-normal">Область в файле</th>
            <th class="tw:py-4 tw:pr-8 tw:font-normal">Заполнено</th>
            <th class="tw:py-4 tw:font-normal">Своя область</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in c.sheets.value" :key="s.name" class="tw:border-t tw:border-t-border">
            <td class="tw:py-4 tw:pr-8 tw:max-w-110 tw:truncate" :title="s.name">{{ s.name }}</td>
            <td class="tw:py-4 tw:pr-8 tw:font-data" :class="{ 'tw:text-warn-fg': s.clipped }">{{ s.printArea ?? '—' }}</td>
            <td class="tw:py-4 tw:pr-8 tw:font-data">{{ s.usedRange ?? '—' }}</td>
            <td class="tw:py-4">
              <input
                class="tw:w-full tw:h-24 tw:font-data tw:text-[12px] tw:[&.bad]:border-down"
                :class="{ bad: c.areaErrors[s.name] }"
                :value="options.printAreas[s.name] ?? ''"
                :title="c.areaErrors[s.name] || 'Например A1:N40; несколько — через запятую. Пусто — как в файле'"
                placeholder="A1:N40"
                spellcheck="false"
                @change="c.setArea(s.name, ($event.target as HTMLInputElement).value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </template>
    <p v-else class="tw:m-0 tw:text-muted tw:text-[12px]">Области печати и масштаб меняются у файлов XLSX. Этот файл напечатается как задано в нём — чтобы поправить, сохраните его в XLSX.</p>
  </div>
</template>
