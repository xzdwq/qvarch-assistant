<script setup lang="ts">
/** The open request: name, method and address, the tabs and buttons of its features, the answer. */
import { computed } from 'vue'
import { buildUrl, findNode, HTTP_METHODS, type HttpRequest } from '@shared/http'
import { newAuth } from '@shared/httpAuth'
import { methodColor as mColor } from '@shared/httpCollection'
import { isCurl } from '@shared/httpCurl'
import { varHints } from '@shared/httpEnv'
import { isSocketRequest, SOCKET_COLOR, SOCKET_METHOD } from '@shared/httpSocket'
import Icon from '../../components/Icon.vue'
import { backTo } from '../../lib/httpRuns'
import { REQUEST_TABS } from './httpFeatures'
import { partsOf, REQUEST_TAB_VIEWS } from './httpFeatureViews'
import { ICON_BTN } from './httpLook'
import HttpResponse from './HttpResponse.vue'
import HttpTabs from './HttpTabs.vue'
import HttpUrlField from './HttpUrlField.vue'
import { useHttpView } from './httpViewContext'

const props = defineProps<{ req: HttpRequest }>()
const { collection, runner, side, tab } = useHttpView()
const { doc, sel, varMap, takeCurl } = collection
const { running, live, run, abortSingle } = runner
const socket = computed(() => isSocketRequest(props.req, varMap.value))
const ACT = { http: { label: 'Отправить', title: 'Отправить (Ctrl+Enter)' }, ws: { label: 'Подключить', title: 'Открыть соединение (Ctrl+Enter)' } } as const
const act = computed(() => ACT[socket.value ? 'ws' : 'http'])
/** An open stream is ended — with what has come; a request on its way — cut off. */
const stop = computed(() => (live.value ? { label: 'Остановить', title: 'Закрыть соединение: полученные сообщения останутся' } : { label: 'Прервать', title: 'Прервать запрос' }))
const { sideHidden } = side
const BAR = partsOf('requestBar')
/** The variables as they may be seen: a secret's value is dots. */
const seenVars = computed(() => ({ ...varMap.value, ...Object.fromEntries(varHints(doc).map((h) => [h.name, h.value])) }))
/** (an API key of the address is not shown there; the dots — not percent-encoded in a parameter) */
const fullUrl = computed(() => buildUrl({ ...props.req, auth: newAuth('none') }, seenVars.value).replaceAll(encodeURIComponent('•'), '•'))
/** A cURL command pasted into the address: read as a request. */
function onPaste(e: ClipboardEvent): void {
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!isCurl(text)) return
  e.preventDefault()
  takeCurl(text, props.req)
}
/** Opened from a folder's run: the way back to it (backTo — kept apart, the section may be left and opened again). */
const backName = computed(() => {
  const n = backTo.value ? findNode(doc.items, backTo.value) : undefined
  return n?.type === 'folder' ? n.name : undefined
})
</script>

<template>
  <section class="main tw:flex tw:flex-col tw:min-h-0 tw:min-w-0 tw:pt-10 tw:pr-14 tw:pb-12 tw:pl-14 tw:gap-8">
    <div class="line tw:flex tw:items-center tw:gap-8">
      <button v-if="sideHidden" :class="ICON_BTN" title="Показать панель запросов" @click="sideHidden = false"><Icon name="sidebar" :size="14" /></button>
      <button v-if="backName" class="back tw:flex-none tw:inline-flex tw:items-center tw:gap-4 tw:max-w-260 tw:h-28 tw:pt-0 tw:pr-10 tw:pb-0 tw:pl-6 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:text-[12.5px]" :title="`Вернуться к прогону «${backName}»`" @click="(sel = backTo), (backTo = undefined)"><Icon name="chevronLeft" :size="14" />{{ backName }}</button>
      <input v-model="req.name" class="rname tw:min-w-200 tw:max-w-520 tw:flex-1 tw:h-28 tw:py-0 tw:px-6 tw:border-transparent tw:bg-transparent tw:text-[14px] tw:font-semibold tw:text-text-hi tw:hover:border-border-2" spellcheck="false" title="Название запроса" />
      <span class="grow tw:flex-1"></span>
      <component :is="b.view" v-for="b in BAR" :key="b.id" :req="req" />
    </div>
    <div class="send tw:flex tw:gap-6">
      <b v-if="socket" class="tw:flex-none tw:w-104 tw:px-9 tw:self-center tw:font-data" :style="{ color: SOCKET_COLOR }" title="WebSocket: способ задан адресом ws:// или wss://">{{ SOCKET_METHOD }}</b>
      <select v-else v-model="req.method" class="method tw:flex-none tw:w-104 tw:font-data tw:font-bold" :style="{ color: mColor(req.method) }">
        <option v-for="m in HTTP_METHODS" :key="m" :value="m" :style="{ color: mColor(m) }">{{ m }}</option>
      </select>
      <HttpUrlField v-model="req.url" placeholder="https://… · {{переменная}} · или вставьте cURL" @paste="onPaste" @keydown.enter.prevent="run" />
      <button v-if="!running" class="primary go tw:flex-none tw:min-w-110 tw:hover:enabled:border-accent-hi" :title="act.title" @click="run">{{ act.label }}</button>
      <button v-else class="abort go tw:inline-flex tw:items-center tw:justify-center tw:gap-6 tw:border-down tw:bg-down/16 tw:text-down-fg tw:flex-none tw:min-w-110 tw:hover:enabled:bg-hover" :title="stop.title" @click="abortSingle"><Icon name="stop" :size="12" />{{ stop.label }}</button>
    </div>
    <div v-if="fullUrl && fullUrl !== req.url" class="full tw:flex-none tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:text-muted tw:font-data tw:text-[11.5px]" :title="fullUrl">→ {{ fullUrl }}</div>
    <HttpTabs v-model="tab" :node="req" :tabs="REQUEST_TABS" :views="REQUEST_TAB_VIEWS" />
    <HttpResponse :req="req" />
  </section>
</template>
