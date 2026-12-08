<script setup lang="ts">
/**
 * A collection's conditions edited in place (the gear in its head) instead of its text: the folder, the tags, the
 * property rules (a property, a comparison, a value; «есть» — has it at all), the sort, the columns and how many.
 * Every change is written at once (the block's text follows).
 */
import { computed, ref } from 'vue'
import { NOTE_FIELDS, QUERY_OPS, type NoteQuery, type QueryOp, type QueryRule } from '@shared/notebook/noteQuery'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { noteFolders, noteTags, propKeys, propValues } from '../../workspace/notePropsIndex'

const props = defineProps<{ query: NoteQuery }>()
const emit = defineEmits<{ change: [patch: Partial<NoteQuery>] }>()

const keys = computed(() => [...propKeys.value, ...Object.keys(NOTE_FIELDS)])
const OP_TITLES: Record<QueryOp, string> = { '=': 'равно', '!=': 'не равно', '<': 'меньше', '<=': 'не больше', '>': 'больше', '>=': 'не меньше', '~': 'содержит' }

// ---------- folder, tags ----------
const folder = ref(props.query.folder ?? '')
const setFolder = (v: string) => emit('change', { folder: v.trim() || undefined })
const tag = ref('')
function addTag(v = tag.value): void {
  const t = v.trim().replace(/^#/, '').toLowerCase()
  tag.value = ''
  if (t && !props.query.tags.includes(t)) emit('change', { tags: [...props.query.tags, t] })
}
const dropTag = (t: string) => emit('change', { tags: props.query.tags.filter((x) => x !== t) })

// ---------- rules ----------
const setRule = (i: number, r: Partial<QueryRule>) => emit('change', { where: props.query.where.map((x, j) => (j === i ? { ...x, ...r } : x)) })
const dropRule = (i: number) => emit('change', { where: props.query.where.filter((_, j) => j !== i) })
const addRule = () => emit('change', { where: [...props.query.where, { key: propKeys.value[0] ?? 'status', op: '=', value: '' }] })
const opAt = ref(-1)
const opBtn = ref<HTMLElement>()
const opOpen = ref(false)
function pickOp(i: number, e: MouseEvent): void {
  const same = opOpen.value && opAt.value === i
  opAt.value = i
  opBtn.value = e.currentTarget as HTMLElement
  opOpen.value = !same
}
function setOp(op: QueryOp | undefined): void {
  opOpen.value = false
  setRule(opAt.value, op ? { op, value: props.query.where[opAt.value]?.value ?? '' } : { op: undefined, value: undefined })
}

// ---------- sort, columns, limit ----------
const sortKey = ref(props.query.sort[0]?.key ?? '')
const setSort = (key: string, desc = props.query.sort[0]?.desc ?? false) => emit('change', { sort: key.trim() ? [{ key: key.trim(), desc }] : [] })
const columnsText = ref(props.query.columns.join(', '))
const setColumns = () => emit('change', { columns: columnsText.value.split(',').map((x) => x.trim()).filter(Boolean) })
function setLimit(e: Event): void {
  const n = Number((e.target as HTMLInputElement).value)
  emit('change', { limit: Number.isInteger(n) && n > 0 ? n : undefined })
}

const field = 'tw:h-24 tw:min-w-0 tw:px-6 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:text-text tw:text-[12.5px] tw:outline-none tw:focus:border-accent-line'
const iconBtn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
const label = 'tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap'
</script>

<template>
  <div class="tw:grid tw:grid-cols-[auto_minmax(0,1fr)] tw:items-center tw:gap-x-10 tw:gap-y-6 tw:min-w-0 tw:p-8 tw:border tw:border-border tw:rounded-[6px]" @mousedown.stop>
    <span :class="label">Папка</span>
    <SuggestInput v-model="folder" :options="noteFolders" :class="field" placeholder="любая" @commit="setFolder" @cancel="folder = query.folder ?? ''" />

    <span :class="label">Теги</span>
    <span class="tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:min-w-0">
      <span v-for="t in query.tags" :key="t" class="tw:inline-flex tw:items-center tw:gap-2 tw:h-22 tw:pl-6 tw:rounded-[10px] tw:bg-accent/15 tw:text-accent-fg tw:text-[12px]">
        #{{ t }}<button type="button" :class="iconBtn" title="Убрать тег" @click="dropTag(t)"><Icon name="x" :size="11" /></button>
      </span>
      <SuggestInput v-model="tag" :options="noteTags.filter((t) => !query.tags.includes(t))" :class="field" class="tw:w-140" placeholder="+ тег" @commit="addTag" @cancel="tag = ''" />
    </span>

    <span :class="label" class="tw:self-start tw:pt-4">Условия</span>
    <span class="tw:flex tw:flex-col tw:gap-4 tw:min-w-0">
      <span v-for="(r, i) in query.where" :key="i" class="tw:grid tw:grid-cols-[minmax(80px,160px)_auto_minmax(0,1fr)_22px] tw:items-center tw:gap-4 tw:min-w-0">
        <SuggestInput :model-value="r.key" :options="keys" :class="field" @commit="(v) => v.trim() && setRule(i, { key: v.trim() })" />
        <button type="button" class="tw:inline-flex tw:items-center tw:h-24 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover" @mousedown.prevent @click="pickOp(i, $event)">{{ r.op ? OP_TITLES[r.op] : 'есть' }}</button>
        <SuggestInput v-if="r.op" :model-value="r.value ?? ''" :options="propValues(r.key)" :class="field" placeholder="значение, today, today+7" @commit="(v) => setRule(i, { value: v.trim() })" />
        <span v-else></span>
        <button type="button" :class="iconBtn" title="Убрать условие" @click="dropRule(i)"><Icon name="x" :size="12" /></button>
      </span>
      <button type="button" class="tw:inline-flex tw:items-center tw:gap-4 tw:self-start tw:h-22 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12px] tw:hover:bg-hover tw:hover:text-text" @click="addRule"><Icon name="plus" :size="12" />Условие</button>
    </span>

    <span :class="label">Сортировка</span>
    <span class="tw:flex tw:items-center tw:gap-4 tw:min-w-0">
      <SuggestInput v-model="sortKey" :options="keys" :class="field" class="tw:flex-1" placeholder="по имени" @commit="(v) => setSort(v)" @cancel="sortKey = query.sort[0]?.key ?? ''" />
      <button type="button" :class="iconBtn" :disabled="!query.sort.length" :title="query.sort[0]?.desc ? 'По убыванию' : 'По возрастанию'" @click="setSort(query.sort[0]?.key ?? '', !query.sort[0]?.desc)"><Icon :name="query.sort[0]?.desc ? 'sortDesc' : 'sortAsc'" :size="13" /></button>
    </span>

    <span :class="label">Столбцы</span>
    <input v-model="columnsText" :class="field" placeholder="все свойства (через запятую)" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @blur="setColumns" />

    <span :class="label">Не больше</span>
    <input :value="query.limit ?? ''" type="number" min="1" :class="field" class="tw:w-80" placeholder="все" @change="setLimit" />

    <Popover v-model:open="opOpen" :anchor="opBtn" :width="150" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
      <button type="button" class="tw:flex tw:items-center tw:h-26 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:hover:bg-hover" @click="setOp(undefined)">есть</button>
      <button v-for="op in QUERY_OPS" :key="op" type="button" class="tw:flex tw:items-center tw:gap-8 tw:h-26 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:hover:bg-hover tw:[&.on]:text-accent-fg" :class="{ on: query.where[opAt]?.op === op }" @click="setOp(op)">
        <span class="tw:w-20 tw:font-data tw:text-muted">{{ op }}</span>{{ OP_TITLES[op] }}
      </button>
    </Popover>
  </div>
</template>
