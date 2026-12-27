<script setup lang="ts">
/** What differs in two answers: the status, the lines (long equal stretches folded). */
import { computed, ref, watch } from 'vue'
import type { AnswersDiff } from '@shared/httpExamples'
import { foldRows, type Side } from '@shared/textDiff'

const props = defineProps<{ diff: AnswersDiff }>()
const opened = ref(new Set<number>())
watch(() => props.diff, () => (opened.value = new Set()))
const view = computed(() => foldRows(props.diff.rows, 2, opened.value))
function unfold(from: number, to: number): void {
  opened.value = new Set([...opened.value, ...Array.from({ length: to - from }, (_, i) => from + i)])
}
const same = computed(() => props.diff.stats.same && !props.diff.status)
/** The sides of a line and their looks. */
const LOOK = { l: { bg: 'tw:bg-down/10', mark: 'tw:bg-down/35' }, r: { bg: 'tw:bg-up/10', mark: 'tw:bg-up/30' } } as const
const sidesOf = (row: { kind: string; l?: Side; r?: Side }) => (['l', 'r'] as const).map((id) => ({ id, side: row[id], look: row.kind === 'same' || !row[id] ? '' : LOOK[id].bg }))
</script>

<template>
  <p v-if="same" class="tw:m-0 tw:text-up-fg tw:text-[12.5px]">Ответы одинаковые</p>
  <template v-else>
    <div class="tw:flex tw:items-center tw:gap-10 tw:font-data tw:text-[12px] tw:whitespace-nowrap">
      <b v-if="diff.status" class="tw:text-warn">статус {{ diff.status.left }} → {{ diff.status.right }}</b>
      <span v-if="diff.stats.same" class="tw:text-muted">тело одинаковое</span>
      <template v-else><span class="tw:text-up-fg">+{{ diff.stats.added }}</span><span class="tw:text-down-fg">−{{ diff.stats.removed }}</span><span class="tw:text-warn">~{{ diff.stats.changed }}</span></template>
    </div>
    <div v-if="!diff.stats.same" class="tw:border tw:border-border tw:rounded-r2 tw:overflow-hidden tw:font-data tw:text-[12px] tw:leading-[1.5]">
      <template v-for="(v, k) in view" :key="k">
        <button v-if="'fold' in v" class="tw:block tw:w-full tw:h-24 tw:py-0 tw:px-10 tw:border-0 tw:rounded-none tw:bg-panel tw:text-muted tw:text-[11.5px] tw:text-left tw:hover:bg-hover" @click="unfold(v.from, v.to)">⋯ {{ v.fold }} одинаковых строк — показать</button>
        <div v-else class="tw:grid tw:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <span v-for="s in sidesOf(v.row)" :key="s.id" class="tw:min-h-[1.5em] tw:px-8 tw:whitespace-pre-wrap tw:break-all tw:first:border-r tw:first:border-r-border" :class="s.look"><template v-for="(seg, j) in s.side?.segs ?? []" :key="j"><mark v-if="seg.hl && v.row.kind === 'mod'" class="tw:rounded-[2px] tw:text-text-hi" :class="LOOK[s.id].mark">{{ seg.t }}</mark><template v-else>{{ seg.t }}</template></template></span>
        </div>
      </template>
    </div>
  </template>
</template>
