<script setup lang="ts">
/**
 * Messages of an event stream or a WebSocket, as they come: found by a word, opened by a click, held still while they
 * are read; into an open socket (`say`) a message is written below.
 */
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { prettyJson, sizeLabel } from '@shared/httpCollection'
import { feedEndText, type FeedMessage, type HttpFeed } from '@shared/httpFeed'
import { remoteError } from '@shared/remoteError'
import Icon from './Icon.vue'

const props = defineProps<{ feed: HttpFeed; say?: (text: string) => Promise<boolean> }>()
/** So many rows at once: the latest; the older — asked for. */
const PAGE = 200
const query = ref('')
const limit = ref(PAGE)
/** The feed as it was when it was held (undefined — it goes). */
const held = shallowRef<HttpFeed>()
const live = computed(() => !props.feed.ended)
const now = computed(() => held.value ?? props.feed)
const total = (f: HttpFeed) => f.dropped + f.messages.length
const missed = computed(() => (held.value ? total(props.feed) - total(held.value) : 0))
const found = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? now.value.messages.filter((m) => m.text.toLowerCase().includes(q) || m.event?.toLowerCase().includes(q)) : now.value.messages
})
const rows = computed(() => found.value.slice(-limit.value))
const older = computed(() => found.value.length - rows.value.length)
const summary = computed(() => {
  const all = total(props.feed)
  const said = [query.value.trim() ? `найдено ${found.value.length} из ${all}` : `сообщений: ${all}`, props.feed.dropped ? `хранятся последние ${props.feed.messages.length}` : '', feedEndText(props.feed)]
  return said.filter(Boolean).join(' · ')
})
watch(live, (on) => void (on || (held.value = undefined)))

const opened = ref(new Set<number>())
function toggle(m: FeedMessage): void {
  if (!opened.value.delete(m.n)) opened.value.add(m.n)
}
const pad = (n: number, to = 2) => String(n).padStart(to, '0')
const clock = (at: number) => {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}
const line = (m: FeedMessage) => (m.binary ? `${sizeLabel(m.size)} · ${m.text}${m.cut ? '…' : ''}` : m.text.slice(0, 400))
const full = (m: FeedMessage) => (m.binary ? m.text : prettyJson(m.text).text) + (m.cut ? `\n…(показано начало, всего ${sizeLabel(m.size)})` : '')
const copy = (m: FeedMessage) => void navigator.clipboard.writeText(m.text)

// the end is followed while it is what is looked at
const box = ref<HTMLElement>()
let atEnd = true
const onScroll = () => {
  const el = box.value
  if (el) atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24
}
const toEnd = () => void nextTick(() => atEnd && box.value && (box.value.scrollTop = box.value.scrollHeight))
watch(rows, toEnd)
onMounted(toEnd)
async function showOlder(): Promise<void> {
  const el = box.value
  const below = el ? el.scrollHeight - el.scrollTop : 0
  atEnd = false
  limit.value += PAGE
  await nextTick()
  if (el) el.scrollTop = el.scrollHeight - below
}

const draft = ref('')
const error = ref('')
async function send(): Promise<void> {
  const text = draft.value
  if (!text.trim() || !props.say) return
  error.value = ''
  try {
    // (typed on meanwhile — left)
    if ((await props.say(text)) && draft.value === text) draft.value = ''
  } catch (e) {
    error.value = remoteError(e)
  }
}
const onEnter = (e: KeyboardEvent) => {
  // (Enter that ends a word of an input method is not ours)
  if (e.shiftKey || e.isComposing) return
  e.preventDefault()
  e.stopPropagation()
  void send()
}
const BTN = 'tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-26 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg tw:hover:bg-hover tw:[&.on]:text-accent-fg'
</script>

<template>
  <div class="feed tw:flex tw:flex-col tw:min-w-0 tw:overflow-hidden">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-30 tw:pl-10 tw:pr-6 tw:border-b tw:border-b-border tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap">
      <Icon name="search" :size="12" class="tw:flex-none" />
      <input v-model="query" class="tw:flex-1 tw:min-w-60 tw:h-24 tw:p-0 tw:border-0 tw:bg-transparent tw:text-[12px]" placeholder="Найти в сообщениях" spellcheck="false" autocomplete="off" @keydown.esc="query = ''" />
      <span class="tw:min-w-0 tw:truncate" :class="{ 'tw:text-down-fg': feed.ended === 'error' }" :title="summary">{{ summary }}</span>
      <span v-if="missed" class="tw:flex-none tw:text-accent-fg">+{{ missed }}</span>
      <button v-if="live" :class="[BTN, { on: held }]" :title="held ? 'Показывать дальше' : 'Остановить показ: сообщения принимаются'" @click="held = held ? undefined : feed"><Icon :name="held ? 'play' : 'pause'" :size="12" /></button>
    </div>
    <div ref="box" class="rows tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:overflow-x-hidden tw:font-data tw:text-[12px]" @scroll.passive="onScroll">
      <button v-if="older" class="tw:w-full tw:h-26 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:hover:bg-hover" @click="showOlder">Показать раньше ({{ older }})</button>
      <p v-if="!rows.length" class="tw:m-10 tw:font-ui tw:text-muted">{{ query.trim() ? 'Ничего не найдено' : live ? 'Соединение открыто, сообщений пока нет' : 'Сообщений не было' }}</p>
      <div v-for="m in rows" :key="m.n" class="msg tw:group/msg tw:border-b tw:border-b-border">
        <div class="tw:flex tw:items-center tw:gap-8 tw:h-26 tw:px-10 tw:cursor-pointer tw:hover:bg-hover" @click="toggle(m)">
          <span class="tw:flex-none tw:text-dim tw:text-[11px]">{{ clock(m.at) }}</span>
          <b class="tw:flex-none" :class="m.dir === 'out' ? 'tw:text-info-fg' : 'tw:text-up-fg'" :title="m.dir === 'out' ? 'Отправлено' : 'Получено'">{{ m.dir === 'out' ? '↑' : '↓' }}</b>
          <span v-if="m.event" class="tw:flex-none tw:max-w-[30%] tw:truncate tw:px-5 tw:rounded-r1 tw:bg-panel-3 tw:text-text-2 tw:text-[11px]">{{ m.event }}</span>
          <span class="tw:flex-1 tw:min-w-0 tw:truncate" :class="{ 'tw:text-muted': m.binary }">{{ line(m) }}</span>
          <button :class="BTN" class="tw:opacity-0 tw:group-hover/msg:opacity-100" title="Копировать" @click.stop="copy(m)"><Icon name="copy" :size="12" /></button>
        </div>
        <pre v-if="opened.has(m.n)" class="tw:m-0 tw:py-6 tw:px-12 tw:max-h-360 tw:overflow-auto tw:bg-panel-2 tw:font-data tw:text-[12px] tw:whitespace-pre-wrap tw:wrap-anywhere tw:select-text">{{ full(m) }}<template v-if="m.id">
id: {{ m.id }}</template></pre>
      </div>
    </div>
    <div v-if="say" class="tw:flex-none tw:flex tw:items-end tw:gap-6 tw:p-6 tw:border-t tw:border-t-border">
      <textarea v-model="draft" rows="1" class="tw:flex-1 tw:min-w-0 tw:min-h-28 tw:max-h-160 tw:py-5 tw:px-8 tw:[field-sizing:content] tw:resize-none tw:font-data tw:text-[12px]" placeholder="Сообщение · Enter — отправить, Shift+Enter — новая строка" spellcheck="false" @keydown.enter="onEnter"></textarea>
      <span v-if="error" class="tw:max-w-[40%] tw:self-center tw:truncate tw:text-down-fg tw:text-[12px]" :title="error">{{ error }}</span>
      <button :class="BTN" class="tw:[&&]:h-28" title="Отправить сообщение" :disabled="!draft.trim()" @click="send"><Icon name="send" :size="14" /></button>
    </div>
  </div>
</template>
