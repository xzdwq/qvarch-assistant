<script setup lang="ts">
/** The request's examples (named, removed) and two answers compared: the last one, a kept run, an example. */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import type { HttpRequest } from '@shared/http'
import type { HttpHistoryItem } from '@shared/httpAnswer'
import { statusClass } from '@shared/httpCollection'
import { compareAnswers, type AnswersDiff } from '@shared/httpExamples'
import { remoteError } from '@shared/remoteError'
import Icon from '../../../../components/Icon.vue'
import { results } from '../../../../lib/httpRuns'
import { HINT, ICON_BTN, STATUS } from '../../httpLook'
import { whenLabel } from '../../whenLabel'
import { answerOf, LAST } from './answers'
import HttpAnswersDiff from './HttpAnswersDiff.vue'

const props = defineProps<{ req: HttpRequest }>()
const history = ref<HttpHistoryItem[]>([])
const left = ref('')
const right = ref(LAST)
const diff = shallowRef<AnswersDiff>()
const error = ref('')
const examples = computed(() => props.req.examples ?? [])
const kept = computed(() => history.value.filter((x) => x.status !== undefined))
async function load(): Promise<void> {
  history.value = await window.qa.httpHistory(props.req.id).catch(() => [])
  // (first of all — against the example, else against the answer before)
  if (!left.value) left.value = examples.value.at(-1)?.id ?? kept.value[1]?.id ?? ''
}
onMounted(load)
// a new answer: the history has one more
watch(() => results.get(props.req.id), () => void load())
watch(() => examples.value.length, (n, was) => n > was && (left.value = examples.value.at(-1)!.id))
let asked = 0
watch(
  () => [left.value, right.value, results.get(props.req.id)] as const,
  async ([l, r]) => {
    const mine = ++asked
    diff.value = undefined
    error.value = ''
    if (!l || !r) return
    try {
      const [a, b] = await Promise.all([answerOf(props.req, l), answerOf(props.req, r)])
      if (mine === asked) diff.value = compareAnswers(a, b)
    } catch (e) {
      if (mine === asked) error.value = remoteError(e)
    }
  },
  { immediate: true },
)
function drop(i: number): void {
  const [gone] = props.req.examples!.splice(i, 1)
  if (left.value === gone.id) left.value = ''
  if (right.value === gone.id) right.value = LAST
}
const SIDES = [
  { label: 'Было', at: left },
  { label: 'Стало', at: right },
]
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8">
    <div v-if="examples.length" class="tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r2 tw:overflow-hidden">
      <div v-for="(e, i) in examples" :key="e.id" class="tw:flex tw:items-center tw:gap-8 tw:h-32 tw:px-8 tw:border-b tw:border-b-border tw:last:border-b-0 tw:whitespace-nowrap">
        <b :class="[STATUS, statusClass(e.status)]">{{ e.status }}</b>
        <input v-model="e.name" class="tw:flex-1 tw:min-w-0 tw:h-24 tw:border-transparent tw:bg-transparent tw:text-[12.5px] tw:hover:border-border-2" spellcheck="false" title="Название примера" />
        <span class="tw:flex-none tw:text-muted tw:text-[12px]">{{ whenLabel(e.at) }}</span>
        <button :class="ICON_BTN" title="Удалить пример" @click="drop(i)"><Icon name="trash" :size="12" /></button>
      </div>
    </div>
    <p v-else :class="HINT" class="tw:[&&]:mt-0">Примеров нет. Сохраните ответ звёздочкой над ним — и следующие ответы можно будет сравнивать с этим образцом. Токены и куки из заголовков в пример не попадают.</p>
    <div class="tw:flex tw:items-center tw:gap-10 tw:whitespace-nowrap tw:min-w-0">
      <label v-for="s in SIDES" :key="s.label" class="tw:flex-1 tw:min-w-0 tw:max-w-360 tw:flex tw:items-center tw:gap-6 tw:text-text-2 tw:text-[12.5px]">{{ s.label }}
        <select v-model="s.at.value" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:text-[12px]">
          <option value="" disabled>выберите ответ</option>
          <option :value="LAST">Последний ответ</option>
          <optgroup v-if="examples.length" label="Примеры"><option v-for="e in examples" :key="e.id" :value="e.id">{{ e.name }} · {{ e.status }}</option></optgroup>
          <optgroup v-if="kept.length" label="История"><option v-for="h in kept" :key="h.id" :value="h.id">{{ whenLabel(h.at) }} · {{ h.status }}{{ h.env ? ` · ${h.env}` : '' }}</option></optgroup>
        </select>
      </label>
    </div>
    <p v-if="error" class="tw:m-0 tw:text-down-fg tw:text-[12px]">{{ error }}</p>
    <HttpAnswersDiff v-else-if="diff" :diff="diff" />
  </div>
</template>
