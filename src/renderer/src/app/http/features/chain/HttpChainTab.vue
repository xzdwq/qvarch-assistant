<script setup lang="ts">
/** A folder's run: when it stops, what is tried again, the data table, each step's outcome (of a table — by its rows). */
import { computed, ref, watch } from 'vue'
import { DEFAULT_STOP_ON, type HttpFolder } from '@shared/http'
import { parseRows, rowLabel, type HttpChainRun, type StepMark } from '@shared/httpChainPlan'
import { requestMark, statusClass } from '@shared/httpCollection'
import Icon from '../../../../components/Icon.vue'
import StopOnPicker from '../../../../components/StopOnPicker.vue'
import { abortChain, backTo, failedKey, results } from '../../../../lib/httpRuns'
import { GHOST_BTN, HINT, STATUS } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'
import HttpChainData from './HttpChainData.vue'
import HttpChainRetry from './HttpChainRetry.vue'

const props = defineProps<{ folder: HttpFolder }>()
const { collection, runner } = useHttpView()
const { varMap } = collection
const { folderReqs, myChain, chainBusy, planError, runFolder, rerunFailed } = runner
const set = (o: Partial<HttpChainRun>) => void (props.folder.run = { ...props.folder.run, ...o })
const dataOpen = ref(!!props.folder.run?.dataOn)
/** The table: how many rows, or why it does not read. */
const table = computed(() => {
  const r = props.folder.run
  if (!r?.dataOn || !r.data?.trim()) return undefined
  try {
    return { rows: parseRows(r.data).rows.length }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
})
const failedCount = computed(() => myChain.value?.steps.filter((s) => s.failed).length ?? 0)

// ---------- a table's run: a row picked, its steps shown ----------
const rowNumbers = computed(() => {
  const p = myChain.value?.plan
  return p?.rows ? (p.onlyRows ?? p.rows.map((_, i) => i)) : []
})
const byRow = computed(() => {
  const out = new Map<number, StepMark[]>()
  for (const s of myChain.value?.steps ?? []) out.set(s.row, [...(out.get(s.row) ?? []), s])
  return out
})
const lastRow = computed(() => myChain.value?.steps.at(-1)?.row ?? rowNumbers.value[0] ?? 0)
const picked = ref<number>()
watch(() => myChain.value?.runId, () => (picked.value = undefined))
const row = computed(() => picked.value ?? lastRow.value)
const rowState = (n: number) => {
  const steps = byRow.value.get(n)
  if (!steps) return ''
  return steps.some((s) => s.failed) ? 'bad' : steps.length === myChain.value?.plan.ids.length ? 'good' : ''
}
const marks = computed(() => new Map((byRow.value.get(row.value) ?? []).map((s) => [s.id, s])))
/** The step that is on its way (of the row shown). */
const now = computed(() => {
  const c = myChain.value
  if (!c?.running) return undefined
  const at = c.steps.length % c.plan.ids.length
  const running = rowNumbers.value.length ? rowNumbers.value[Math.floor(c.steps.length / c.plan.ids.length)] : 0
  return running === row.value || !rowNumbers.value.length ? c.plan.ids[at] : undefined
})
/** A step opened (the way back to the run remembered): the answer of the row shown, when it is kept. */
function openStep(id: string): void {
  const kept = myChain.value?.failed.get(failedKey(row.value, id))
  if (kept) results.set(id, kept)
  backTo.value = collection.sel.value
  collection.sel.value = id
}
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-10">
    <div class="tw:flex tw:items-center tw:gap-8 tw:whitespace-nowrap tw:min-w-0">
      <button v-if="!myChain?.running" class="primary go tw:flex-none tw:min-w-110" :disabled="chainBusy || !folderReqs.length" :title="chainBusy ? 'Уже выполняется другая папка' : 'Выполнить все запросы папки сверху вниз (Ctrl+Enter)'" @click="runFolder">Запустить</button>
      <button v-else class="abort tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:gap-6 tw:min-w-110 tw:border-down tw:bg-down/16 tw:text-down-fg tw:hover:enabled:bg-hover" title="Прервать: текущий запрос обрывается, следующие не выполняются" @click="abortChain"><Icon name="stop" :size="12" />Прервать</button>
      <StopOnPicker :model-value="folder.stopOn ?? DEFAULT_STOP_ON" @update:model-value="(v) => (folder.stopOn = v)" />
      <HttpChainRetry :run="folder.run ?? {}" @set="set" />
      <button :class="[GHOST_BTN, 'tw:[&&]:h-30 tw:[&.on]:border-accent', { on: dataOpen }]" title="Прогнать папку на каждую строку таблицы: CSV или JSON" @click="dataOpen = !dataOpen"><Icon name="table" :size="13" />Данные<b v-if="table" class="tw:font-semibold" :class="table.error ? 'tw:text-down-fg' : 'tw:text-text-hi'">{{ table.error ? 'ошибка' : table.rows }}</b></button>
    </div>
    <HttpChainData v-if="dataOpen" :run="folder.run ?? {}" :error="table?.error" @set="set" />
    <div v-if="myChain || planError" class="tw:flex tw:items-center tw:gap-10 tw:min-w-0 tw:h-26 tw:whitespace-nowrap tw:text-[12.5px]">
      <span v-if="planError" class="tw:min-w-0 tw:truncate tw:text-down-fg" :title="planError">{{ planError }}</span>
      <template v-else-if="myChain">
        <span class="tw:min-w-0 tw:truncate" :class="myChain.stopped ? 'tw:text-down-fg' : 'tw:text-text-2'" :title="myChain.stopped">
          <template v-if="myChain.running">Выполняется {{ myChain.steps.length + 1 }} из {{ myChain.total }}…</template>
          <template v-else>{{ myChain.stopped ?? `Готово: ${myChain.steps.length} из ${myChain.total}` }}</template>
        </span>
        <span v-if="failedCount" class="tw:flex-none tw:text-down-fg">упало: {{ failedCount }}</span>
        <button v-if="failedCount && !myChain.running" :class="GHOST_BTN" :disabled="chainBusy" :title="myChain.plan.rows ? 'Ещё раз — только строки таблицы, где что-то упало (каждая целиком)' : 'Ещё раз — только упавшие запросы'" @click="rerunFailed"><Icon name="refresh" :size="12" />Только упавшие</button>
      </template>
    </div>
    <div v-if="rowNumbers.length" class="tw:flex tw:flex-wrap tw:gap-3 tw:max-h-84 tw:overflow-y-auto">
      <button v-for="n in rowNumbers" :key="n" class="tw:min-w-28 tw:h-22 tw:py-0 tw:px-5 tw:border tw:border-border-2 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:font-data tw:text-[11px] tw:[&.good]:text-up-fg tw:[&.good]:bg-up/10 tw:[&.bad]:text-down-fg tw:[&.bad]:bg-down/12 tw:[&.cur]:border-accent" :class="[rowState(n), { cur: n === row }]" :title="`Строка ${n + 1}: ${rowLabel(myChain?.plan.rows?.[n])}`" @click="picked = n">{{ n + 1 }}</button>
    </div>
    <div class="chain tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r2 tw:overflow-hidden">
      <div
        v-for="(x, i) in folderReqs"
        :key="x.req.id"
        class="cr tw:flex tw:items-center tw:gap-10 tw:min-h-34 tw:py-0 tw:px-12 tw:border-b tw:border-b-border tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-default tw:last:border-b-0 tw:hover:not-[&.now]:bg-hover tw:[&.now]:bg-accent/12 tw:[&.bad]:[box-shadow:inset_3px_0_0_var(--down)]"
        :class="{ now: now === x.req.id, bad: marks.get(x.req.id)?.failed }"
        title="Открыть запрос (вернуться к прогону — стрелкой «назад»)"
        @click="openStep(x.req.id)"
      >
        <span class="tw:flex-none tw:w-22 tw:text-muted tw:font-data tw:text-[11px] tw:text-right">{{ i + 1 }}</span>
        <b class="tw:flex-none tw:w-34 tw:font-data tw:text-[9.5px] tw:font-bold" :style="{ color: requestMark(x.req, varMap).color }">{{ requestMark(x.req, varMap).label }}</b>
        <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:font-data">{{ [...x.path, x.req.name].join(' / ') }}</span>
        <span v-if="now === x.req.id" class="tw:flex-none tw:w-12 tw:h-12 tw:border-2 tw:border-border-2 tw:[&&]:border-t-accent tw:rounded-[50%] tw:animate-[Shared-spin_0.8s_linear_infinite]"></span>
        <template v-else-if="marks.get(x.req.id)">
          <span v-if="marks.get(x.req.id)!.tries > 1" class="tw:flex-none tw:text-warn tw:text-[11.5px]" title="Сколько раз отправлен">×{{ marks.get(x.req.id)!.tries }}</span>
          <b v-if="marks.get(x.req.id)!.status" :class="[STATUS, statusClass(marks.get(x.req.id)!.status!)]">{{ marks.get(x.req.id)!.status }}</b>
          <span v-if="marks.get(x.req.id)!.time" class="tw:flex-none tw:text-muted">{{ marks.get(x.req.id)!.time }} мс</span>
          <span v-if="marks.get(x.req.id)!.checks" class="tw:flex-none tw:font-data tw:text-[11.5px] tw:text-text-2" title="Проверок прошло">✓ {{ marks.get(x.req.id)!.checks }}</span>
          <span v-if="marks.get(x.req.id)!.failed" class="tw:min-w-0 tw:max-w-[40%] tw:truncate tw:text-down-fg tw:text-[12px]" :title="marks.get(x.req.id)!.failed">{{ marks.get(x.req.id)!.failed }}</span>
        </template>
      </div>
      <p v-if="!folderReqs.length" :class="HINT" class="tw:[&&]:m-10">В папке нет запросов</p>
    </div>
  </div>
</template>
