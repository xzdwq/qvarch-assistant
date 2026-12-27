<script setup lang="ts">
/**
 * The variables offered while `{{` is typed in any field of the section (one list for all of them — it listens to
 * the section, no field needs to know): ↑ ↓ choose, Enter / Tab / a click put the name in, Esc closes.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { matchHints, varHints, varTyped, type VarHint } from '@shared/httpEnv'
import Popover from '../../../../components/Popover.vue'
import { useHttpView } from '../../httpViewContext'
import { MENU, MENU_ROW } from '../../httpLook'

const props = defineProps<{ root?: HTMLElement }>()
const { doc } = useHttpView().collection
const field = ref<HTMLInputElement>()
const query = ref<string>()
const idx = ref(0)
const list = ref<HTMLElement[]>([])
const hints = computed(() => (query.value === undefined ? [] : matchHints(varHints(doc), query.value).slice(0, 100)))
const open = computed({ get: () => hints.value.length > 0, set: (on) => void (on || (query.value = undefined)) })
const width = (el: HTMLElement) => Math.min(520, Math.max(260, el.offsetWidth))
const height = (room: number) => Math.min(260, room)

/** What is being typed at the caret now (a field with no caret — a number, a tick — has none). */
const typed = (el: HTMLInputElement) => (el.selectionStart === null || el.readOnly ? undefined : varTyped(el.value, el.selectionStart))
function look(e: Event): void {
  const el = e.target
  if (!(el instanceof HTMLInputElement)) return
  field.value = el
  query.value = typed(el)?.query
  idx.value = 0
}
function take(h: VarHint): void {
  const el = field.value
  const t = el && typed(el)
  query.value = undefined
  if (!el || !t) return
  el.setRangeText(`{{${h.name}}}`, t.from, t.to, 'end')
  // (the field's own v-model hears it; the place after «}}» offers nothing)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
}
const move = (step: number) => void (idx.value = (idx.value + step + hints.value.length) % hints.value.length)
const pick = () => take(hints.value[idx.value])
const KEYS = new Map<string, () => void>([
  ['ArrowDown', () => move(1)],
  ['ArrowUp', () => move(-1)],
  ['Enter', pick],
  ['Tab', pick],
])
function onKey(e: KeyboardEvent): void {
  const act = open.value && e.target === field.value && !e.ctrlKey && !e.metaKey && !e.altKey && KEYS.get(e.key)
  if (!act) return
  // (the field's own Enter — sending the request — waits)
  e.preventDefault()
  e.stopPropagation()
  act()
}
const leave = (e: FocusEvent) => void (e.target === field.value && (query.value = undefined))
watch(idx, (i) => list.value[i]?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })

const listen = (el: HTMLElement | undefined, on: boolean) => {
  const f = on ? 'addEventListener' : 'removeEventListener'
  el?.[f]('input', look)
  el?.[f]('keydown', onKey as EventListener, true)
  el?.[f]('focusout', leave as EventListener)
}
watch(() => props.root, (el, was) => (listen(was, false), listen(el, true)), { immediate: true })
onBeforeUnmount(() => listen(props.root, false))
</script>

<template>
  <Popover v-model:open="open" :anchor="field" :width="width" align-left :chrome="0" :max-height="height" :class="MENU" @mousedown.prevent>
    <button v-for="(h, i) in hints" :key="h.name" ref="list" :class="[MENU_ROW, 'tw:hover:bg-transparent', { cur: i === idx }]" @mousemove="idx = i" @click="take(h)">
      <b class="tw:flex-none tw:max-w-[50%] tw:truncate tw:font-data tw:font-medium">{{ h.name }}</b><span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-muted tw:font-data tw:text-[11.5px]">{{ h.value }}</span><span class="tw:flex-none tw:max-w-[30%] tw:truncate tw:text-dim tw:text-[11px]">{{ h.from }}</span>
    </button>
  </Popover>
</template>
