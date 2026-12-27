<script setup lang="ts">
/** The answer: status, time and size; the script's result, the checks, the body, the headers, the log (chain steps, qa.log). */
import { computed } from 'vue'
import { VIEW_TAB } from '@renderer/lib/tabLook'
import type { HttpRequest } from '@shared/http'
import { answerFileName } from '@shared/httpAnswer'
import { methodColor as mColor, methodShort as short, sizeLabel as size, statusClass as statusCls } from '@shared/httpCollection'
import { remoteError } from '@shared/remoteError'
import CodeArea from '../../components/CodeArea.vue'
import HttpFeed from '../../components/HttpFeed.vue'
import Icon from '../../components/Icon.vue'
import HttpAnswerBody from './HttpAnswerBody.vue'
import { partsOf } from './httpFeatureViews'
import { HINT, ICON_BTN, STATUS, TAB, TAB_COUNT } from './httpLook'
import { useHttpView } from './httpViewContext'
import type { ResponseTab } from './useHttpRunner'
import { whenLabel } from './whenLabel'

const props = defineProps<{ req: HttpRequest }>()
const { result, rtab, running, live, say, past } = useHttpView().runner
const BAR = partsOf('answerBar')
const answer = computed(() => result.value?.response)
/** Messages have come (or may come yet). */
const feed = computed(() => answer.value?.feed)
const passed = computed(() => result.value?.checks?.filter((c) => c.ok).length ?? 0)
/** The answer's tabs, those there is something for. */
const tabs = computed<Array<{ id: ResponseTab; label: string; count?: string | number; bad?: boolean }>>(() => {
  const r = result.value
  if (!r) return []
  return [
    ...(r.hasResult ? [{ id: 'result' as const, label: 'Результат' }] : []),
    ...(r.checks ? [{ id: 'checks' as const, label: 'Проверки', count: `${passed.value}/${r.checks.length}`, bad: passed.value < r.checks.length }] : []),
    ...(feed.value ? [{ id: 'messages' as const, label: 'Сообщения', count: feed.value.dropped + feed.value.messages.length || undefined }] : []),
    // (a socket's body is its messages; a stream's as it came — once it is over)
    ...(r.response && (!feed.value || (feed.value.kind === 'sse' && feed.value.ended)) ? [{ id: 'body' as const, label: 'Тело' }] : []),
    ...(r.response ? [{ id: 'headers' as const, label: 'Заголовки', count: r.response.headers.length }] : []),
    { id: 'log' as const, label: 'Журнал', count: r.logs.length + r.chain.length || undefined },
  ]
})
const prettyResult = computed(() => {
  const r = result.value?.result
  return typeof r === 'string' ? r : JSON.stringify(r, null, 2)
})
async function save(): Promise<void> {
  const a = answer.value
  if (!a?.raw) return
  try {
    await window.qa.httpSaveAnswer(props.req.id, a.raw, answerFileName(a))
  } catch (e) {
    alert(remoteError(e))
  }
}
</script>

<template>
  <div class="resp tw:flex-[1_1_55%] tw:min-h-160 tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r3 tw:bg-panel tw:overflow-hidden">
    <div class="rbar tw:flex-none tw:flex tw:items-center tw:gap-10 tw:h-34 tw:pr-4 tw:pl-12 tw:border-b tw:border-b-border tw:whitespace-nowrap">
      <span class="cap">Ответ</span>
      <template v-if="answer">
        <b :class="[STATUS, statusCls(answer.status)]">{{ answer.status }} {{ answer.statusText }}</b>
        <span v-if="live && !past" class="tw:flex-none tw:inline-flex tw:items-center tw:gap-6 tw:text-up-fg tw:text-[11.5px]"><i class="tw:w-6 tw:h-6 tw:rounded-full tw:bg-up"></i>открыто</span>
        <span v-else class="tw:flex-none tw:text-muted tw:font-data tw:text-[11.5px]">{{ answer.time }} мс · {{ size(answer.size) }}</span>
      </template>
      <span v-if="past" class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11.5px]" title="Ответ из истории">из истории, {{ whenLabel(past.item.at) }}{{ past.item.env ? ` · ${past.item.env}` : '' }}</span>
      <span v-if="result?.error" class="tw:min-w-0 tw:shrink-[99] tw:truncate tw:text-down-fg tw:text-[12px]" :title="result.error">{{ result.error }}</span>
      <span class="tw:flex-1"></span>
      <span class="tw:flex tw:min-w-0 tw:shrink-[2] tw:overflow-x-auto tw:overflow-y-hidden tw:[scrollbar-width:none]">
        <button v-for="t in tabs" :key="t.id" :class="[TAB, VIEW_TAB, { on: rtab === t.id }]" @click="rtab = t.id">{{ t.label }}<i v-if="t.count" :class="[TAB_COUNT, { 'tw:[&&]:text-down-fg': t.bad }]">{{ t.count }}</i></button>
      </span>
      <span class="tw:flex-none tw:flex">
        <button v-if="answer?.raw && answer.size" :class="ICON_BTN" title="Сохранить ответ в файл — байт в байт" @click="save"><Icon name="download" :size="14" /></button>
        <component :is="b.view" v-for="b in BAR" :key="b.id" :req="req" />
      </span>
    </div>
    <HttpFeed v-if="rtab === 'messages' && feed" :key="`f${req.id}`" :feed="feed" :say="live && !past && feed.kind === 'ws' ? say : undefined" class="tw:flex-1 tw:min-h-0" />
    <div v-else class="rbody tw:flex-1 tw:min-h-0 tw:overflow-auto tw:p-8">
      <p v-if="!result" :class="HINT">{{ running ? 'Отправляю…' : 'Нажмите «Отправить» или Ctrl+Enter' }}</p>
      <CodeArea v-else-if="rtab === 'result' && result.hasResult" :key="`r${req.id}`" :model-value="prettyResult" lang="json" readonly :min-height="80" />
      <div v-else-if="rtab === 'checks' && result.checks" class="tw:flex tw:flex-col tw:gap-2 tw:text-[12.5px]">
        <div v-for="(c, i) in result.checks" :key="i" class="tw:flex tw:items-baseline tw:gap-8 tw:py-3 tw:px-4">
          <Icon :name="c.ok ? 'check' : 'x'" :size="12" class="tw:flex-none" :class="c.ok ? 'tw:text-up-fg' : 'tw:text-down-fg'" />
          <span class="tw:min-w-0 tw:wrap-anywhere">{{ c.label }}<span v-if="!c.ok" class="tw:text-down-fg"> — {{ c.got }}</span></span>
        </div>
      </div>
      <HttpAnswerBody v-else-if="rtab === 'body' && answer" :request="req.id" :answer="answer" />
      <div v-else-if="rtab === 'headers' && answer">
        <div v-for="([k, v], i) in answer.headers" :key="i" class="tw:grid tw:grid-cols-[220px_minmax(0,1fr)] tw:gap-10 tw:py-3 tw:px-4 tw:border-b tw:border-b-border tw:font-data tw:text-[12px]"><b class="tw:text-info-fg tw:font-medium">{{ k }}</b><span class="tw:wrap-anywhere">{{ v }}</span></div>
      </div>
      <div v-else class="tw:flex tw:flex-col tw:gap-2 tw:font-data tw:text-[12px]">
        <div v-for="(c, i) in result.chain" :key="`c${i}`" class="tw:flex tw:items-center tw:gap-8 tw:py-4 tw:px-6 tw:border-l-2 tw:border-l-info tw:bg-panel-2 tw:[&.bad]:border-l-down" :class="{ bad: c.error }">
          <b class="tw:flex-none tw:w-34 tw:text-[9.5px] tw:font-bold" :style="{ color: mColor(c.method) }">{{ short(c.method) }}</b><span>{{ c.name }}</span><span class="tw:text-muted tw:truncate">{{ c.url }}</span>
          <b v-if="c.status" :class="[STATUS, statusCls(c.status)]">{{ c.status }}</b><span v-if="c.time" class="tw:text-muted">{{ c.time }} мс</span><span v-if="c.error" class="tw:text-down-fg tw:truncate">{{ c.error }}</span>
        </div>
        <div v-for="(l, i) in result.logs" :key="`l${i}`" class="tw:py-2 tw:px-6 tw:whitespace-pre-wrap tw:text-text-2">{{ l }}</div>
        <p v-if="result.error" class="tw:m-0 tw:py-2 tw:px-6 tw:wrap-anywhere tw:text-down-fg">{{ result.error }}</p>
        <p v-if="!result.chain.length && !result.logs.length && !result.error" :class="HINT">{{ past ? 'В истории хранится только сам ответ' : 'Пусто — qa.log(…) в скриптах пишет сюда' }}</p>
      </div>
    </div>
  </div>
</template>
