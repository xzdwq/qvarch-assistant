<script setup lang="ts">
/**
 * «Подборка» (```notes, shared/notebook/noteQuery): the notes whose folder, tags and properties fit, live — as a
 * table (a column's head sorts by it), a list, or a board by one property (a card moved — the note's property
 * changes). «+» — a new note with the values the collection asks for; the gear — its conditions edited in place.
 */
import { computed, ref, watch } from 'vue'
import { dayKey } from '@shared/timeline'
import type { PropValue } from '@shared/notebook/noteProps'
import { propLabel } from '@shared/notebook/listItems'
import { boardColumns, fieldOf, newNoteProps, parseQuery, queryBody, queryColumns, runQuery, QUERY_VIEWS, QUERY_VIEW_TITLES, type NoteQuery, type QueryNote, type QueryView } from '@shared/notebook/noteQuery'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { openNote } from '@renderer/lib/mentions'
import FoldHead from '../../ui/FoldHead.vue'
import ListChip from '../../ui/ListChip.vue'
import { useBlockFold } from '../../ui/blockFold'
import { propKeys, queryNotes } from '../../workspace/notePropsIndex'
import NotesBoard from './NotesBoard.vue'
import ResizableOutput from '../../ui/ResizableOutput.vue'
import NotesQueryEditor from './NotesQueryEditor.vue'
import { newNoteWith, setNoteProp } from './useNoteWrites'

const props = defineProps<{ src: string; path?: string; onChange?: (src: string) => void }>()
const fold = useBlockFold()
const body = (src: string) => src.split('\n').slice(1, -1).join('\n')
const q = ref<NoteQuery>(parseQuery(body(props.src)))
let mine = props.src
watch(
  () => props.src,
  (s) => {
    if (s === mine) return
    mine = s
    q.value = parseQuery(body(s))
  },
)
function save(): void {
  const md = `${props.src.split('\n')[0]}\n${queryBody(q.value)}\n${props.src.split('\n').at(-1)}`
  if (md === mine) return
  mine = md
  props.onChange?.(md)
}

const notes = computed(() => runQuery(q.value, queryNotes.value, dayKey(Date.now()), props.path))
const columns = computed(() => queryColumns(q.value, notes.value))
/** What the collection asks for, in words (its head). */
const summary = computed(() =>
  [q.value.folder ? `в ${q.value.folder}` : '', ...q.value.tags.map((t) => `#${t}`), ...q.value.where.map((r) => (r.op ? `${r.key} ${r.op} ${r.value ?? ''}`.trim() : r.key))].filter(Boolean).join(' · '),
)
const error = ref('')
const fail = (e: unknown) => (error.value = e instanceof Error ? e.message : String(e))

function setView(v: QueryView): void {
  q.value.view = v
  if (v === 'board' && !q.value.group) q.value.group = columns.value[0] ?? 'status'
  save()
}
/** A column's head: sorted by it; again — the other way; a third time — not by it. */
function sortBy(key: string): void {
  const s = q.value.sort[0]
  q.value.sort = s?.key !== key ? [{ key, desc: false }] : s.desc ? [] : [{ key, desc: true }]
  save()
}
const sortMark = (key: string) => (q.value.sort[0]?.key === key ? (q.value.sort[0].desc ? 'sortDesc' : 'sortAsc') : '')

// ---------- the conditions, edited ----------
const editing = ref(false)
function edit(patch: Partial<NoteQuery>): void {
  q.value = { ...q.value, ...patch }
  save()
}

// ---------- the board's property ----------
const groupBtn = ref<HTMLElement>()
const groupOpen = ref(false)
function setGroup(k: string): void {
  groupOpen.value = false
  q.value.group = k
  save()
}
const lanes = computed(() => (q.value.view === 'board' && q.value.group ? boardColumns(notes.value, q.value.group) : []))
function moveTo(path: string, value: string): void {
  error.value = ''
  setNoteProp(path, q.value.group!, value || undefined).catch(fail)
}

// ---------- a cell ----------
const cell = (n: QueryNote, key: string) => fieldOf(n, key)
/** A value as words (a list's links — their labels). */
const shown = (v: PropValue | undefined) => (v === undefined ? '' : propLabel(v))
function toggle(n: QueryNote, key: string, v: boolean): void {
  error.value = ''
  setNoteProp(n.path, key, !v).catch(fail)
}

// ---------- a new note ----------
const here = computed(() => (props.path ?? '').split('/').slice(0, -1).join('/'))
async function add(groupValue?: string): Promise<void> {
  error.value = ''
  try {
    const p = await newNoteWith(q.value.folder ?? here.value, 'Новая заметка', newNoteProps(q.value, q.value.group && groupValue !== undefined ? { key: q.value.group, value: groupValue } : undefined))
    await openNote(p)
  } catch (e) {
    fail(e)
  }
}
const btn = 'tw:inline-flex tw:items-center tw:justify-center tw:gap-4 tw:h-24 tw:py-0 tw:px-6 tw:border-0 tw:leading-none tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:text-[12px] tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8 tw:min-w-0 tw:pt-8 tw:px-10 tw:pb-10 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel tw:[contain:inline-size]">
    <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:whitespace-nowrap">
      <FoldHead icon="layers" kind="Подборка" :fold="fold" />
      <span class="tw:flex-none tw:py-1 tw:px-7 tw:rounded-[10px] tw:bg-accent/15 tw:text-accent-fg tw:font-data tw:text-[11.5px]">{{ notes.length }}</span>
      <span class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[12px]" :title="summary">{{ summary || 'все заметки' }}</span>
      <span class="tw:flex-1"></span>
      <button v-if="q.view === 'board'" ref="groupBtn" :class="btn" title="Колонки доски — по свойству" @mousedown.prevent @click="groupOpen = !groupOpen"><Icon name="columns" :size="12" />{{ q.group }}</button>
      <span class="tw:inline-flex tw:flex-none tw:items-stretch tw:h-24 tw:border tw:border-border-2 tw:rounded-[6px] tw:overflow-hidden">
        <button v-for="v in QUERY_VIEWS" :key="v" class="tw:inline-flex tw:items-center tw:h-full tw:py-0 tw:px-7 tw:border-0 tw:rounded-none tw:leading-none tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:hover:text-text tw:[&.on]:bg-accent/18 tw:[&.on]:text-accent-fg" :class="{ on: q.view === v }" @mousedown.prevent @click="setView(v)">{{ QUERY_VIEW_TITLES[v] }}</button>
      </span>
      <button class="nb-edit" :class="[btn, { 'tw:bg-accent/18 tw:text-accent-fg': editing }]" title="Условия, вид и столбцы подборки" @mousedown.prevent @click="editing = !editing"><Icon name="settings" :size="13" /></button>
      <button class="nb-edit" :class="btn" title="Новая заметка с условиями подборки" @mousedown.prevent @click="add()"><Icon name="plus" :size="13" /></button>
    </div>
    <template v-if="!fold || fold.open">
      <NotesQueryEditor v-if="editing" :query="q" @change="edit" />
      <p v-if="error" class="tw:m-0 tw:text-down-fg tw:text-[12px]">{{ error }}</p>
      <p v-if="!notes.length" class="tw:m-0 tw:py-6 tw:text-muted tw:text-[12.5px]">Нет заметок под условия. Свойства заметки задаются командой «@Свойства».</p>
      <ResizableOutput v-else inner :height="q.height" @keep="(height) => edit({ height })">
      <div v-if="q.view === 'table'" class="tw:min-w-0 tw:max-h-[var(--out-h,520px)] tw:overflow-auto">
        <table class="tw:w-full tw:border-collapse tw:text-[12.5px]">
          <thead>
            <tr class="tw:text-left tw:text-muted tw:text-[11.5px]">
              <th v-for="k in ['file.name', ...columns]" :key="k" class="tw:sticky tw:top-0 tw:h-26 tw:px-6 tw:border-b tw:border-border-2 tw:bg-panel tw:font-medium tw:whitespace-nowrap tw:cursor-pointer tw:hover:text-text" @click="sortBy(k)">
                {{ k === 'file.name' ? 'Заметка' : k }}<Icon v-if="sortMark(k)" :name="sortMark(k)" :size="11" class="tw:ml-3 tw:align-[-1px]" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="n in notes" :key="n.path" class="tw:hover:bg-hover">
              <td class="tw:h-26 tw:px-6 tw:border-b tw:border-border tw:max-w-280 tw:truncate">
                <a class="tw:text-accent-fg tw:cursor-pointer tw:hover:underline" :title="n.path" @click="openNote(n.path)">{{ n.name }}</a>
              </td>
              <td v-for="k in columns" :key="k" class="tw:h-26 tw:px-6 tw:border-b tw:border-border tw:max-w-240 tw:truncate tw:text-text-2" :title="shown(cell(n, k))">
                <input v-if="typeof cell(n, k) === 'boolean'" type="checkbox" :checked="cell(n, k) === true" @change="toggle(n, k, cell(n, k) === true)" />
                <span v-else-if="Array.isArray(cell(n, k))" class="tw:flex tw:items-center tw:gap-3 tw:min-w-0 tw:overflow-hidden">
                  <ListChip v-for="item in cell(n, k) as string[]" :key="item" :item="item" />
                </span>
                <template v-else>{{ shown(cell(n, k)) }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else-if="q.view === 'list'" class="tw:flex tw:flex-col tw:min-w-0 tw:max-h-[var(--out-h,520px)] tw:overflow-auto">
        <a v-for="n in notes" :key="n.path" class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-26 tw:px-6 tw:rounded-r2 tw:cursor-pointer tw:whitespace-nowrap tw:hover:bg-hover" :title="n.path" @click="openNote(n.path)">
          <Icon name="note" :size="13" class="tw:flex-none tw:text-muted" />
          <span class="tw:flex-none tw:max-w-[50%] tw:truncate tw:text-text tw:text-[12.5px]">{{ n.name }}</span>
          <span class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11.5px]">{{ columns.map((k) => shown(cell(n, k))).filter(Boolean).join(' · ') }}</span>
        </a>
      </div>
      <NotesBoard v-else :lanes="lanes" :group="q.group ?? ''" :columns="columns" @move="moveTo" @add="add" @open="openNote" />
      </ResizableOutput>
    </template>
    <Popover v-model:open="groupOpen" :anchor="groupBtn" :width="200" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
      <p v-if="!propKeys.length" class="tw:m-0 tw:py-4 tw:px-8 tw:text-muted">У заметок ещё нет свойств</p>
      <button v-for="k in propKeys" :key="k" type="button" class="tw:flex tw:items-center tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:hover:bg-hover tw:[&.on]:text-accent-fg" :class="{ on: q.group === k }" @click="setGroup(k)">{{ k }}</button>
    </Popover>
  </div>
</template>
