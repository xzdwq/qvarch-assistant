<script setup lang="ts">
/**
 * A table shown as a board (modelBoards): its columns as lanes with their cells as cards, or a lane per value of one column
 * with its rows as cards. A card dragged — to another place in its lane or to another lane; a lane dragged by its head
 * — another order. «+» — a new card; a click on a card — its text typed there, or its row in the table.
 */
import { computed, ref } from 'vue'
import DragChip from '@renderer/components/DragChip.vue'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import { useBlockReadonly } from '../../ui/blockReadonly'
import BoardField from './BoardField.vue'
import { boardOf } from './modelBoards'
import { optionTone, writeCell, type BoardBy, type TableModel } from './model'
import { useBoardDrag, type BoardPart } from './useBoardDrag'

const props = defineProps<{ table: TableModel; by: BoardBy; height?: number }>()
const emit = defineEmits<{ change: [edit: (t: TableModel) => void]; open: [cell: { r: number; c: number }] }>()
const readonly = useBlockReadonly()
const TONES = 8
const LANES_H = 520

const root = ref<HTMLElement>()
const board = computed(() => boardOf(props.by))
const change = (edit: (t: TableModel) => void) => emit('change', edit)
const { lanes, source, at, onDown } = useBoardDrag(
  () => props.table,
  () => board.value,
  () => root.value,
  change,
)
const isSource = (kind: BoardPart['kind'], id: string) => source.value?.kind === kind && source.value.id === id
const label = computed(() => {
  const s = source.value
  if (!s) return ''
  const named = s.kind === 'lane' ? lanes.value.find((l) => l.id === s.id)?.title : lanes.value.flatMap((l) => l.cards).find((c) => c.id === s.id)?.lines[0]?.title
  return named || 'без названия'
})
function press(e: PointerEvent, part: BoardPart): void {
  if (readonly.value || (e.target as HTMLElement).closest('button, textarea, a')) return
  onDown(e, part)
}

// ---------- typed on the board: a card's text, a new card, a new lane ----------
const typing = ref<{ kind: 'card' | 'new' | 'lane'; id: string }>()
const isTyping = (kind: 'card' | 'new' | 'lane', id = '') => typing.value?.kind === kind && typing.value.id === id
const cell = (card: string) => board.value.cellOf(props.table, card)
function openCard(card: string): void {
  if (readonly.value) return
  if (board.value.typed) typing.value = { kind: 'card', id: card }
  else emit('open', cell(card))
}
const textOf = (card: string) => props.table.rows[cell(card).r]?.[cell(card).c] ?? ''
function putText(card: string, text: string): void {
  const { r, c } = cell(card)
  change((t) => writeCell(t, r, c, text))
}
const LANE_BUTTON = 'nb-edit tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div ref="root" class="tw:relative tw:flex tw:items-start tw:gap-8 tw:min-w-0 tw:mt-6 tw:overflow-x-auto tw:pb-4">
    <div
      v-for="l in lanes"
      :key="l.id"
      :data-lane="l.id"
      :data-flip="`lane:${l.id}`"
      class="tw:flex tw:flex-col tw:flex-none tw:gap-6 tw:w-220 tw:p-6 tw:rounded-r3 tw:bg-wash/4"
      :class="{ 'tw:outline tw:outline-accent-line tw:bg-accent/10': isSource('lane', l.id) }"
      :style="{ maxHeight: `${height ?? LANES_H}px` }"
    >
      <div class="tw:flex tw:flex-none tw:items-center tw:gap-6 tw:min-w-0 tw:h-22 tw:px-2 tw:whitespace-nowrap" :class="{ 'tw:cursor-grab': l.movable && !readonly }" :title="l.over ? `${l.over} / ${l.title}` : l.title" @pointerdown="l.movable && press($event, { kind: 'lane', id: l.id })">
        <i v-if="l.toned" class="tw:flex-none tw:w-8 tw:h-8 tw:rounded-full tw:[background:var(--c)]" :style="{ '--c': `var(--option-${optionTone(l.id, TONES)})` }"></i>
        <span class="tw:min-w-0 tw:truncate tw:text-[12px]" :class="l.movable ? 'tw:text-text tw:font-semibold' : 'tw:text-muted'">{{ l.title }}</span>
        <span class="tw:flex-none tw:text-muted tw:font-data tw:text-[11px]">{{ l.cards.length }}</span>
        <span v-if="l.over" class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-right tw:text-muted tw:text-[11px]">{{ l.over }}</span>
        <span v-else class="tw:flex-1"></span>
        <button v-if="l.movable && !l.cards.length && lanes.length > 1" :class="LANE_BUTTON" title="Убрать пустую колонку" @mousedown.prevent @click="change((t) => board.removeLane(t, l.id))"><Icon name="x" :size="12" /></button>
        <button :class="LANE_BUTTON" title="Новая карточка в этой колонке" @mousedown.prevent @click="typing = { kind: 'new', id: l.id }"><Icon name="plus" :size="12" /></button>
      </div>
      <!-- (no scrollbar flashing while cards travel past the list's end) -->
      <div data-cards class="tw:relative tw:flex tw:flex-col tw:gap-6 tw:min-h-30" :class="source ? 'tw:overflow-y-hidden' : 'tw:overflow-y-auto'">
        <template v-for="card in l.cards" :key="card.id">
          <BoardField v-if="isTyping('card', card.id)" :text="textOf(card.id)" @put="(x) => putText(card.id, x)" @leave="typing = undefined" />
          <div
            v-else
            :data-card="card.id"
            :data-flip="`card:${card.id}`"
            class="tw:flex tw:flex-col tw:flex-none tw:gap-2 tw:min-w-0 tw:py-6 tw:px-8 tw:border tw:rounded-r2"
            :class="[isSource('card', card.id) ? 'tw:border-accent-line tw:bg-accent/10' : 'tw:border-border-2 tw:bg-panel tw:hover:border-accent-line', { 'tw:cursor-grab': !readonly }]"
            @pointerdown="press($event, { kind: 'card', id: card.id })"
            @click="openCard(card.id)"
          >
            <template v-for="(x, i) in card.lines" :key="i">
              <span v-if="x.title || !i" class="tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px]" :title="x.title"><Markdown v-if="x.title" inline :text="x.title" /><span v-else class="tw:text-muted">без названия</span></span>
              <span v-if="x.facts" class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11px]" :title="x.facts">{{ x.facts }}</span>
            </template>
          </div>
        </template>
        <BoardField v-if="isTyping('new', l.id)" placeholder="Текст карточки" @put="(x) => change((t) => board.addCard(t, l.id, x))" @leave="typing = undefined" />
      </div>
    </div>
    <div v-if="isTyping('lane')" class="tw:flex-none tw:w-180"><BoardField placeholder="Название колонки" @put="(x) => x.trim() && change((t) => board.addLane(t, x.trim()))" @leave="typing = undefined" /></div>
    <button v-else class="nb-edit tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-wash/4 tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Новая колонка доски" @mousedown.prevent @click="typing = { kind: 'lane', id: '' }"><Icon name="plus" :size="13" /></button>
    <DragChip v-if="source" v-bind="at" :label="label" :icon="source.kind === 'lane' ? 'columns' : 'note'" />
  </div>
</template>
