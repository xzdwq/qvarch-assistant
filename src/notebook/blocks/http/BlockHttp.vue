<script setup lang="ts">
import { SEG_TAB } from '@renderer/lib/tabLook'
import { useBlockFold } from '../../ui/blockFold'
import { computed, reactive, ref, watch } from 'vue'
import ValueView from '../../ui/ValueView.vue'
import { useFold } from '@renderer/lib/foldState'
import CodeArea from '@renderer/components/CodeArea.vue'
import Icon from '@renderer/components/Icon.vue'
import ResizableOutput from '../../ui/ResizableOutput.vue'
import RunHead from '../../ui/RunHead.vue'
import { useBlockRun } from '../../ui/useBlockRun'
import { useFenceSource } from '../../ui/useFenceSource'
import { hideSetting, type BlockSettings, type HttpKindSetting } from '../../ui/blockSettings'
import { hiddenMask, noteRun, reactionsWaiting } from '@nb/engine'
import { resolvePath, valueText } from '@nb/domain/values'
import { docVarMap, envNamed, varHints, type VarHint } from '@shared/httpEnv'
import { emptyHttpDoc, kv, newRequest, type HttpDoc } from '@shared/http'
import { graphqlErrors } from '@shared/graphql/document'
import { missingVars } from '@shared/httpFill'
import GraphqlEditor from '@renderer/app/http/features/graphql/GraphqlEditor.vue'
import LoginNote from '@renderer/app/http/features/graphql/LoginNote.vue'
import { followHttpDoc, withHttpDoc } from '@renderer/lib/httpImport'
import { varCompletion } from '@renderer/lib/httpVarCompletion'
import { varValues } from '@renderer/lib/varValues'
import { varPieces } from '@shared/varPieces'
import { addressRange, asGraphql, isGoodStatus, isGraphqlText, joinGraphql, parseHttpText, splitGraphql, splitHttpText } from './httpText'
import { batchToggle } from '../../ui/batchToggle'
import { runOnSetting } from '../../ui/runOn'
import { liveFeedOf } from './liveAnswer'
import HttpFeed from '@renderer/components/HttpFeed.vue'
import { fieldPaths, HIDDEN_ON_SCREEN, isHiddenPath, patternsUnder } from '@shared/notebook/hiddenFields'

/**
 * A request in a note (the .http format): run here, its answer shown under it and published into the note's
 * context under its name — {{login.body.token}} in the next block, in the text.
 */
const props = defineProps<{ src: string; path: string; line: number; onChange?: (src: string) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const fence = useFenceSource(props)
const { parts, body } = fence
const graphql = computed(() => isGraphqlText(body.value))
/** Plain HTTP or GraphQL; the built-in browser's sign-in: a GraphQL request takes it by itself, any other — when asked. */
const httpKind = computed<HttpKindSetting>(() => {
  const { login, timeout, live } = parts.value.info
  return {
    graphql: graphql.value,
    setGraphql: (on) => void (body.value = asGraphql(body.value, on)),
    login: login ? login === 'browser' : graphql.value,
    setLogin: (on) => fence.patchInfo({ login: on === graphql.value ? undefined : on ? 'browser' : 'none' }),
    ownLogin: !!login,
    timeout,
    setTimeout: (sec) => fence.patchInfo({ timeout: sec }),
    live: !!live,
    setLive: (on) => fence.patchInfo({ live: on || undefined }),
  }
})
/** Its settings behind the gear: what it is, whose variables fill it, what it hides from the AI. */
const settings = computed<BlockSettings>(() => (void parts.value.info.hide, { httpKind: httpKind.value, httpEnv: { name: parts.value.info.env, set: (env) => fence.patchInfo({ env }) }, runOn: runOnSetting(fence, props), hide: hideSetting(fence, () => props.path) }))
/** The HTTP section's variables as this block takes them: of its own environment, or of the one picked there. */
function sectionHints(doc: HttpDoc): VarHint[] {
  const env = parts.value.info.env
  return varHints(env ? { ...doc, env: envNamed(doc, env)?.id } : doc).map((h) => ({ ...h, from: `HTTP: ${h.from}` }))
}
/** What `{{` offers: the note's values with their fields (they win), then the HTTP section's variables. */
async function hints(): Promise<VarHint[]> {
  const own = Object.entries(noteRun(props.path).ctx).flatMap(([name, v]) => [name, ...fieldPaths(v?.value, 60).filter((p) => p.includes('.')).map((p) => `${name}.${p}`)])
  const http = await withHttpDoc(sectionHints, false).catch(() => [])
  const taken = new Set(own)
  return [...own.map((name) => ({ name, value: '', from: 'из заметки' })), ...http.filter((h) => !taken.has(h.name))]
}
const httpDoc = followHttpDoc()
const httpHints = computed(() => new Map(httpDoc.value ? sectionHints(httpDoc.value).map((h) => [h.name, h]) : []))
/** A variable as the run fills it: the note's value (what it hides — masked), else the HTTP section's. */
function valueOf(path: string): VarHint | undefined {
  const name = /^[A-Za-z_$][\w$]*/.exec(path)?.[0]
  const own = name === undefined ? undefined : noteRun(props.path).ctx[name]
  if (!own || name === undefined) return httpHints.value.get(path)
  const got = resolvePath({ [name]: own.value }, path)
  return got.ok ? { name: path, value: hiddenMask().text(valueText(got.value), HIDDEN_ON_SCREEN), from: 'из заметки' } : undefined
}

// ---------- a GraphQL request: its head, its document and variables in editors of their own ----------
const ql = reactive({ head: '', text: '', variables: '' })
/** What the three make together: a text that is not it came from outside. */
let joined = ''
watch(
  body,
  (text) => {
    if (text === joined || !isGraphqlText(text)) return
    joined = text
    const { head, body: under } = splitHttpText(text)
    Object.assign(ql, { head }, splitGraphql(under))
  },
  { immediate: true, flush: 'sync' },
)
watch(ql, () => {
  if (!graphql.value) return
  joined = joinGraphql(ql.head, ql)
  body.value = joined
})
/** The head as it is typed (all of the text when the request is a plain one). */
const top = computed({
  get: () => (graphql.value ? ql.head : body.value),
  set: (text) => {
    if (!graphql.value) body.value = text
    // (the word GRAPHQL typed away: all of it is a plain request's text again)
    else if (isGraphqlText(text)) ql.head = text
    else body.value = joinGraphql(text, ql)
  },
})
const sectionDoc = computed<HttpDoc>(() => {
  const doc = httpDoc.value ?? emptyHttpDoc()
  const env = parts.value.info.env
  return env ? { ...doc, env: envNamed(doc, env)?.id } : doc
})
/** The values of the names the request has, as the run fills them. */
const vars = computed(() => {
  const ctx = Object.fromEntries(Object.entries(noteRun(props.path).ctx).map(([k, v]) => [k, v?.value]))
  const own = missingVars(body.value, {}).flatMap((path) => {
    const got = resolvePath(ctx, path)
    return got.ok ? [[path, valueText(got.value)] as const] : []
  })
  return { ...docVarMap(sectionDoc.value), ...Object.fromEntries(own) }
})
/** How the server is asked for its schema: as the block's request goes. */
const asked = computed(() => {
  const p = parseHttpText(ql.head)
  const fillAll = (s: string) => s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (all, name: string) => vars.value[name] ?? all)
  return { ...newRequest('Схема'), method: 'POST' as const, url: fillAll(p.url), headers: p.headers.map(([k, v]) => kv(k, fillAll(v))), options: { cookies: httpKind.value.login } }
})
const errors = computed(() => (graphql.value && shown.value?.response ? graphqlErrors(shown.value.response.body) : []))
async function withoutLogin(): Promise<void> {
  httpKind.value.setLogin(false)
  await go()
}
/** The address's variables with their values (shown while the block is not being edited). */
const address = computed(() => {
  const { from, to } = addressRange(top.value)
  return varPieces(top.value.slice(from, to), valueOf).map((p) => ({ ...p, from: p.from + from, to: p.to + from }))
})
const offered = [varCompletion(hints)]
const extensions = [...offered, varValues(() => address.value)]
const { key, run, shown, start, stop, report } = useBlockRun(props, 'http', fence)
const rename = (name: string | undefined) => fence.patchInfo({ name })
const batch = batchToggle(fence)
/** Its stream while it goes on; the messages waiting for the blocks they run. */
const feed = computed(() => (run.value?.state === 'run' ? liveFeedOf(run.value) : undefined))
const queue = computed(() => reactionsWaiting(noteRun(props.path)))
const queued = computed(() => (parts.value.info.name ? [queue.value.waiting ? `ждут обработки: ${queue.value.waiting}` : '', queue.value.lost ? `не обработано: ${queue.value.lost}` : ''].filter(Boolean).join(' · ') : ''))
/** Runs the request as typed (written into the note first). */
async function go(): Promise<void> {
  fence.flush()
  await start()
}
/** The answer's height, as its edge was dragged. */
const keepHeight = (h: number | undefined) => fence.patchInfo({ h })
const tab = ref<'body' | 'headers' | 'sent'>('body')
const statusCls = computed(() => {
  const s = shown.value?.response?.status ?? 0
  return isGoodStatus(s) ? 'ok' : s >= 400 ? 'err' : 'warn'
})
const size = (n?: number) => (n === undefined ? '' : n < 1024 ? `${n} Б` : n < 1048576 ? `${(n / 1024).toFixed(1)} КБ` : `${(n / 1048576).toFixed(2)} МБ`)
/** The answer's hidden fields (`hide=body.token`): the body's — under it; a header — `headers.<name>`. */
const bodyHide = computed(() => {
  const h = parts.value.info.hide
  if (!h) return undefined
  const under = patternsUnder(h, 'body')
  return under === 'all' ? [] : under
})
const headerHidden = (k: string) => !!parts.value.info.hide && isHiddenPath(['headers', k], parts.value.info.hide)
/** The hidden headers revealed by a click (in memory only). */
const shownHeaders = ref(new Set<number>())
const flipHeader = (i: number) => {
  const s = new Set(shownHeaders.value)
  if (!s.delete(i)) s.add(i)
  shownHeaders.value = s
}
// (folded or open — as it was left, back from another tab too)
const open = useFold(() => `${props.path}#${key.value}#result`, true)
</script>

<template>
  <div class="bh tw:contain-[inline-size] tw:flex tw:flex-col tw:gap-6 tw:pt-8 tw:pr-10 tw:pb-10 tw:pl-10 tw:border tw:border-border tw:[&&]:border-l-3 tw:[&&]:border-l-(--block-http) tw:rounded-[8px] tw:bg-panel" @keydown.ctrl.enter="(e: KeyboardEvent) => !(e.target as Element).closest('.cm-editor') && (e.preventDefault(), go())">
    <RunHead :settings="settings" :fold="fold" :batch="batch" :report="report" send="http" icon="api" :kind="[graphql ? 'GraphQL' : 'HTTP', parts.info.env].filter(Boolean).join(' · ')" :name="parts.info.name" :run="run" name-placeholder="ответ" @rename="rename" @run="go" @stop="stop" />
    <template v-if="!fold || fold.open">
    <div class="bh-ed"><CodeArea v-model="top" lang="http" :run="go" :extensions="extensions" :min-height="40" placeholder="GET https://…   (заголовки строками, пустая строка, тело)" /></div>
    <GraphqlEditor v-if="graphql" :body="ql" :request="asked" :doc="sectionDoc" :vars="vars" :extensions="offered" :min-height="60" single :run="go" />
    <p v-if="run?.request?.missing.length" class="bh-miss tw:m-0 tw:text-warn-fg tw:text-[12px]">Нет значения: <code class="tw:my-0 tw:mx-3 tw:font-data" v-for="m in run.request.missing" :key="m">{{ '{' }}{{ '{' }}{{ m }}{{ '}' }}{{ '}' }}</code> — выполните блок, который его даёт (или задайте переменную в разделе HTTP)</p>
    <template v-if="feed">
      <p v-if="parts.info.hide" class="tw:m-0 tw:text-muted tw:text-[12px]">сообщений: {{ feed.dropped + feed.messages.length }} · содержимое скрыто</p>
      <ResizableOutput v-else inner :height="parts.info.h" @keep="keepHeight"><HttpFeed :feed="feed" class="tw:h-[var(--out-h,240px)] tw:border tw:border-border tw:rounded-[6px] tw:bg-bg" /></ResizableOutput>
    </template>
    <p v-if="queued && (feed || run?.stream)" class="tw:m-0 tw:text-muted tw:text-[12px]">{{ queued }}</p>
    <div v-if="shown && !feed && (shown.response || shown.error)" class="bh-res tw:flex tw:flex-col tw:gap-6">
      <div class="bh-rh tw:flex tw:items-center tw:gap-10 tw:text-[12px] tw:whitespace-nowrap">
        <button class="fold tw:inline-flex tw:w-22 tw:h-22 tw:items-center tw:justify-center tw:p-0 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :title="open ? 'Свернуть ответ' : 'Показать ответ'" @mousedown.prevent @click="open = !open"><Icon name="chevronRight" :size="12" :style="open ? 'transform: rotate(90deg)' : ''" /></button>
        <template v-if="shown.response">
          <b class="st tw:font-data tw:[&.ok]:not-[&.warn]:not-[&.err]:text-up-fg tw:[&.warn]:not-[&.err]:text-warn-fg tw:[&.err]:text-down-fg tw:[&.sent]:max-h-260 tw:[&.sent]:m-0 tw:[&.sent]:py-8 tw:[&.sent]:px-10 tw:[&.sent]:overflow-auto tw:[&.sent]:rounded-[6px] tw:[&.sent]:bg-bg tw:[&.sent]:not-[&.ok]:not-[&.warn]:not-[&.err]:text-text-2 tw:[&.sent]:font-data tw:[&.sent]:text-[12px] tw:[&.sent]:whitespace-pre-wrap tw:[&.sent]:break-all" :class="statusCls">{{ shown.response.status }} {{ shown.response.statusText }}</b>
          <span class="mt tw:text-muted tw:font-data">{{ shown.response.time }} мс · {{ size(shown.response.size) }}</span>
          <span v-if="shown.stream" class="tw:min-w-0 tw:truncate tw:text-muted" :title="shown.stream">{{ shown.stream }}</span>
          <LoginNote :errors="errors" :session="shown.login" />
          <span class="tabs tw:inline-flex tw:gap-2 tw:ml-auto">
            <button class="tw:h-22 tw:py-0 tw:px-8 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-[11.5px]" :class="[SEG_TAB, { on: tab === 'body' }]" @mousedown.prevent @click="tab = 'body'">Тело</button>
            <button class="tw:h-22 tw:py-0 tw:px-8 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-[11.5px]" :class="[SEG_TAB, { on: tab === 'headers' }]" @mousedown.prevent @click="tab = 'headers'">Заголовки · {{ shown.response.headers.length }}</button>
            <button class="tw:h-22 tw:py-0 tw:px-8 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-[11.5px] tw:[&.sent]:max-h-260 tw:[&.sent]:m-0 tw:[&.sent]:overflow-auto tw:[&.sent]:font-data tw:[&.sent]:whitespace-pre-wrap tw:[&.sent]:break-all" :class="[SEG_TAB, { on: tab === 'sent' }]" @mousedown.prevent @click="tab = 'sent'">Отправлено</button>
          </span>
        </template>
        <span v-if="shown.error" class="er tw:text-down-fg tw:overflow-hidden tw:text-ellipsis" :title="shown.error">{{ shown.error }}</span>
        <LoginNote v-if="shown.signIn" :errors="[]" :sign-in="shown.signIn" @without-login="withoutLogin" />
      </div>
      <ResizableOutput v-if="open && shown.response" :inner="tab !== 'headers'" :height="parts.info.h" @keep="keepHeight">
        <div v-if="tab === 'body'" class="bh-out"><ValueView :value="shown.response.body" :name="parts.info.name || 'ответ'" parse :min-height="30" :hide="bodyHide" /></div>
        <table v-else-if="tab === 'headers'" class="hdrs tw:border-collapse tw:font-data tw:text-[12px]">
          <tr v-for="([k, v], i) in shown.response.headers" :key="i"><td class="tw:pt-2 tw:pr-10 tw:pb-2 tw:pl-0 tw:align-top tw:break-all tw:first:text-accent-fg tw:first:whitespace-nowrap">{{ k }}</td><td v-if="headerHidden(k)" class="tw:pt-2 tw:pr-10 tw:pb-2 tw:pl-0 tw:align-top tw:break-all tw:cursor-pointer tw:[&:not(.on)]:text-muted" :class="{ on: shownHeaders.has(i) }" :title="shownHeaders.has(i) ? 'Скрыть' : 'Скрыто от ИИ — показать'" @click="flipHeader(i)">{{ shownHeaders.has(i) ? v : HIDDEN_ON_SCREEN }}</td><td v-else class="tw:pt-2 tw:pr-10 tw:pb-2 tw:pl-0 tw:align-top tw:break-all tw:first:text-accent-fg tw:first:whitespace-nowrap">{{ v }}</td></tr>
        </table>
        <pre v-else class="sent tw:max-h-[var(--out-h,260px)] tw:m-0 tw:py-8 tw:px-10 tw:overflow-auto tw:rounded-[6px] tw:bg-bg tw:text-text-2 tw:font-data tw:text-[12px] tw:whitespace-pre-wrap tw:break-all">{{ shown.request?.method }} {{ shown.request?.url }}
{{ shown.request?.headers.map(([k, v]) => `${k}: ${v}`).join('\n') }}{{ shown.request?.body ? `\n\n${shown.request.body}` : '' }}</pre>
      </ResizableOutput>
    </div>
    </template>
  </div>
</template>

<style scoped src="./BlockHttp.css"></style>
