<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { dispatchBrowserEvent } from '@shared/browser'
import { clockText } from '@shared/timeText'
import type { ExtLogLine } from '@shared/extensions/workerProtocol'
import { EXT_UI } from './extUi'

/** An extension's console: its background's lines and its own notes (newest at the bottom, kept in sight). */
const props = defineProps<{ extId: string }>()
const lines = ref<ExtLogLine[]>([])
const box = ref<HTMLElement>()
/** At the bottom: new lines keep it there (scrolled up — left where it is). */
let stuck = true
watch(
  () => props.extId,
  (id) => {
    lines.value = []
    void window.qa.extensions('log', id).then((l) => props.extId === id && (lines.value = l))
  },
  { immediate: true },
)
const off = window.qa.onBrowser((...e) =>
  dispatchBrowserEvent(
    {
      extLog: (p) => {
        if (p.extId !== props.extId) return
        lines.value = [...lines.value.slice(-299), p.line]
        if (stuck) void nextTick(() => box.value && (box.value.scrollTop = box.value.scrollHeight))
      },
    },
    ...e,
  ),
)
onBeforeUnmount(off)
function onScroll(): void {
  const b = box.value
  if (b) stuck = b.scrollTop + b.clientHeight >= b.scrollHeight - 4
}
function clear(): void {
  lines.value = []
  void window.qa.extensions('clearLog', props.extId)
}
const time = (at: number) => clockText(at, { seconds: true })
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-4">
    <p :class="EXT_UI.cap">Консоль<span class="tw:flex-1"></span><button v-if="lines.length" :class="EXT_UI.icon" class="tw:h-20 tw:text-[11px] tw:normal-case" @click="clear">очистить</button></p>
    <div ref="box" class="tw:max-h-200 tw:min-h-40 tw:overflow-auto tw:p-6 tw:border tw:border-border tw:rounded-[6px] tw:bg-bg tw:font-data tw:text-[11px] tw:leading-[1.45]" @scroll="onScroll">
      <div v-for="(l, i) in lines" :key="i" class="tw:flex tw:gap-6 tw:whitespace-pre-wrap tw:break-all tw:[&.warn]:text-warn-fg tw:[&.error]:text-down-fg" :class="l.level">
        <span class="tw:flex-none tw:text-dim">{{ time(l.at) }}</span><span class="tw:flex-none tw:text-muted" :title="l.from">{{ l.from === 'фон' ? 'фон' : 'стр.' }}</span><span class="tw:min-w-0">{{ l.text }}</span>
      </div>
      <p v-if="!lines.length" class="tw:m-0 tw:text-muted">Пусто: console.log фона пишет сюда</p>
    </div>
  </div>
</template>
