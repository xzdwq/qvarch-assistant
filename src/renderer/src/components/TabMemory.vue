<script setup lang="ts">
/**
 * The status line's memory of the shown tab, with the button that frees what the page no longer needs (the page stays
 * as it is). What was freed is told beside for a while; the page still heavy — starting it anew is offered there too.
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { freedText, stillHeavy } from '@shared/browser/pageMemory'
import { memoryShort } from '@shared/browser/tabStats'
import { remoteError } from '@shared/remoteError'
import Icon from './Icon.vue'

const props = defineProps<{ id: string; kb?: number }>()
const emit = defineEmits<{ changed: [] }>()

/** How long the outcome stays. */
const TOLD_MS = 10_000
interface Outcome {
  text: string
  hint: string
  failed?: boolean
  heavy?: boolean
}
/** Each button's work and what is told of it. */
const WAYS = {
  async free(id: string): Promise<Outcome | undefined> {
    const f = await window.qa.browser('freeMemory', id)
    return f && { text: freedText(f), hint: `Было ${memoryShort(f.before)}, стало ${memoryShort(f.after)}`, heavy: stillHeavy(f) }
  },
  // (no number: the page takes its memory anew as it loads)
  async renew(id: string): Promise<Outcome | undefined> {
    await window.qa.browser('renewPage', id)
    return { text: 'перезапущена', hint: 'Страница открыта заново в новом процессе' }
  },
}
const busy = ref(false)
const told = ref<Outcome>()
let timer: ReturnType<typeof setTimeout> | undefined

function forget(): void {
  clearTimeout(timer)
  told.value = undefined
}
async function run(way: keyof typeof WAYS): Promise<void> {
  const id = props.id
  forget()
  busy.value = true
  let next: Outcome | undefined
  try {
    next = await WAYS[way](id)
  } catch (e) {
    next = { text: 'не вышло', hint: remoteError(e), failed: true }
  }
  // (another tab shown meanwhile: that is not its outcome)
  if (props.id !== id) return
  busy.value = false
  told.value = next
  timer = setTimeout(forget, TOLD_MS)
  emit('changed')
}
watch(
  () => props.id,
  () => (forget(), (busy.value = false)),
)
onBeforeUnmount(forget)
const BTN = 'tw:inline-flex tw:items-center tw:justify-center tw:h-18 tw:py-0 tw:px-4 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:[font:inherit] tw:tracking-[inherit] tw:cursor-default tw:hover:enabled:bg-hover tw:hover:enabled:text-text'
</script>

<template>
  <span class="it n tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums">
    <span title="Память процесса страницы активной вкладки">ПАМЯТЬ <b class="tw:text-text tw:font-semibold">{{ memoryShort(kb) }}</b></span>
    <button :class="[BTN, 'tw:text-muted']" :disabled="busy" title="Освободить память: убрать то, что странице уже не нужно. Без перезагрузки — вход, введённый текст и прокрутка останутся" aria-label="Освободить память страницы" @click="run('free')">
      <Icon :name="busy ? 'refresh' : 'zap'" :size="11" :class="{ 'tw:animate-spin': busy }" />
    </button>
    <template v-if="told">
      <span role="status" :class="told.failed ? 'tw:text-down-fg' : 'tw:text-up-fg'" :title="told.hint">{{ told.text }}</span>
      <button v-if="told.heavy" :class="[BTN, 'tw:text-warn-fg']" title="Остальное занимает сама страница. Открыть её заново в новом процессе: вход и история вкладки останутся, несохранённый текст пропадёт" @click="run('renew')">ПЕРЕЗАПУСТИТЬ</button>
    </template>
  </span>
</template>
