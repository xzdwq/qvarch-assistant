<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useDraft } from '../lib/drafts'
import { dayStart, formatHM, MINUTE, shiftDay } from '@shared/timeline'
import { parseQuick, withTime, type Quick } from '@shared/quickadd'
import type { TaskRef } from '@shared/jira'
import type { Ms } from '@shared/types'
import { isOwnTask } from '@shared/work'
import { withOption, type AttrPick, type EntryAttrs } from '@shared/tracker/attributes'
import { attrDefs } from '../lib/attributes'
import { kindColor, kindLabel, kinds } from '../lib/palette'
import { useQuickSuggest } from '../tracker/quick/useQuickSuggest'
import Icon from './Icon.vue'
import Popover from './Popover.vue'
import TaskSearch from './TaskSearch.vue'
import TimeRange from './TimeRange.vue'
import { shortId } from '@shared/id'

/**
 * One field to add anything to the work: a past piece of time or a plan. Its first line is understood as it is typed
 * (time, duration, task key, #kind, day — see shared/quickadd) and shown under it before Enter; the lines after it
 * (Shift+Enter) — the description. "@" — pick a task, "#" — a kind or a value of an attribute («Проект»…; a word not
 * in its list yet — put there).
 */
export interface QuickDraft {
  day: string
  start: Ms
  end: Ms
  kind: string
  label: string
  description?: string
  task?: TaskRef
  attrs?: EntryAttrs
}
const props = defineProps<{
  day: string
  weekStart: string
  /** Where a line without an exact time goes. */
  place: (q: Quick) => { start: Ms; end: Ms }
}>()
const emit = defineEmits<{
  add: [d: QuickDraft]
  record: [r: { kind: string; label: string }]
  /** The time the line names (on the shown day) — none: no time in it. */
  range: [r: { start: Ms; end: Ms } | null]
}>()

// (the line not added yet — as left, back from another section)
const text = useDraft('quickadd:line')
const inp = ref<HTMLTextAreaElement>()
const focused = ref(false)
const attached = ref<TaskRef>()
/** The attributes' values picked by «#» (attribute id → option id). */
const picked = ref<EntryAttrs>({})
const KIND_KEY = 'qa.quickKind'
const kindSel = ref(readKind())
function readKind(): string {
  try {
    return localStorage.getItem(KIND_KEY) || 'task'
  } catch {
    return 'task'
  }
}
watch(kindSel, (v) => {
  try {
    localStorage.setItem(KIND_KEY, v)
  } catch {
    // fine
  }
})
const shownKinds = computed(() => kinds.value.filter((k) => !k.hidden))
/** The kind button: its icon — the kind the line gets now; its menu — the kinds (the one picked is kept). */
const kindOpen = ref(false)
const kindBtn = ref<HTMLElement>()
const kindNow = computed(() => kinds.value.find((k) => k.id === kind.value))
function pickKind(id: string): void {
  kindSel.value = id
  kindOpen.value = false
}

/** «@» task / «#» kind suggestions: a picked one becomes a chip (the kind / the task). */
const { summaryOf, sug, active, sugOpen, updateSug, pickSug, onSugKey } = useQuickSuggest({
  text: () => text.value,
  setText: (t) => (text.value = t),
  field: () => inp.value,
  kinds: () => shownKinds.value,
  attrs: () => attrDefs.value,
  // (the line breaks stay)
  blanks: / {2,}/g,
  onPick: (type, it) => {
    if (it.attr) void pickAttr(it.attr)
    else if (type === '#') kindSel.value = it.id
    else attached.value = { key: it.id, summary: it.sub ?? '' }
  },
})
/** An attribute's value picked; a new one put into its list first (the settings, every window). */
async function pickAttr(a: AttrPick): Promise<void> {
  let option = a.option
  if (a.create) {
    const r = withOption(attrDefs.value, a.attr, a.label, () => `o${Date.now().toString(36)}${shortId(3)}`)
    option = r.option
    if (option) await window.qa.updateSettings({ attributes: JSON.parse(JSON.stringify(r.defs)) as typeof r.defs })
  }
  if (option) picked.value = { ...picked.value, [a.attr]: option }
}
/** The picked values as chips: the value, the attribute's name and colour. */
const attrChips = computed(() =>
  Object.entries(picked.value).flatMap(([id, opt]) => {
    const d = attrDefs.value.find((x) => x.id === id)
    const label = d?.options.find((o) => o.id === opt)?.label
    return d && label ? [{ id, label, name: d.name, color: d.color }] : []
  }),
)
function dropAttr(id: string): void {
  const { [id]: _gone, ...rest } = picked.value
  picked.value = rest
}
/** The first line is read (time, task, kind…); the rest is the description. */
const firstLine = computed(() => text.value.split('\n')[0])
const description = computed(() => text.value.split('\n').slice(1).join('\n').trim())

/** How the line is read: the shown day, its week, the kinds. */
const parseCtx = () => ({ day: props.day, weekStart: props.weekStart, kinds: kinds.value })
const q = computed(() => parseQuick(firstLine.value, parseCtx()))
const task = computed<TaskRef | undefined>(() => attached.value ?? (q.value.task ? { key: q.value.task, summary: summaryOf(q.value.task) } : undefined))
const kind = computed(() => q.value.kind ?? (task.value && !attached.value ? 'task' : kindSel.value))
// ---------- the day and the time under the line: the wheel / the keys change them ----------
/** The day set by hand in the preview (it wins over the text until the text names another day). */
const dayOv = ref<string>()
watch(
  () => q.value.day,
  () => (dayOv.value = undefined),
)
const finalDay = computed(() => dayOv.value ?? q.value.day)
const range = computed(() => {
  const r = props.place(q.value)
  const shift = dayStart(finalDay.value) - dayStart(q.value.day)
  const start = r.start + shift
  const end = r.end + shift
  return { start, end: end > start ? end : start + Math.max(5 * MINUTE, r.end - r.start) }
})
/** The line's own time (named in it) — else it is placed «авто». */
const timed = computed(() => q.value.start !== undefined)
/** A time set from outside the text (the preview, the timeline): written into the line itself — one source of truth. */
function putTime(start: Ms, end: Ms): void {
  const [first, ...rest] = text.value.split('\n')
  text.value = [withTime(first, parseCtx(), formatHM(start), formatHM(end)), ...rest].join('\n')
}
// the range the line names, told out (the timeline's band follows it); none — no time in the line. At once too: the
// line kept as left (back from another section) brings its band back
watch(
  () => (timed.value && finalDay.value === props.day ? `${range.value.start}|${range.value.end}` : ''),
  (k) => emit('range', k ? { start: range.value.start, end: range.value.end } : null),
  { immediate: true },
)
/** The wheel: up — later (the next day), down — earlier. */
const dirOf = (e: WheelEvent) => ((Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) < 0 ? 1 : -1)
function wheelDay(e: WheelEvent): void {
  e.preventDefault()
  dayOv.value = shiftDay(finalDay.value, dirOf(e))
}
/** The arrows on the day chip: up / right — the next day, down / left — the day before. */
const DAY_KEYS: Partial<Record<string, 1 | -1>> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }
function keyDay(e: KeyboardEvent): void {
  const d = DAY_KEYS[e.key]
  if (!d) return
  e.preventDefault()
  dayOv.value = shiftDay(finalDay.value, d)
}
/** The time set by hand in the preview (TimeRange keeps the start before the end): into the line. */
const setRange = (r: { start: number; end: number }) => putTime(r.start, r.end)
const label = computed(() => q.value.label || (task.value ? `${task.value.key} ${task.value.summary}`.trim() : attrChips.value.map((a) => a.label).join(' · ') || kindLabel(kind.value)))
const ready = computed(() => !!(q.value.label || task.value || q.value.kind || q.value.parts.length || attrChips.value.length || description.value))
const otherDay = computed(() => finalDay.value !== props.day)
const dayText = (d: string) => {
  const s = new Date(`${d}T12:00:00`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function submit(): void {
  if (!ready.value) return
  const r = range.value
  const attrs = Object.keys(picked.value).length ? { ...picked.value } : undefined
  emit('add', { day: finalDay.value, start: r.start, end: r.end, kind: kind.value, label: label.value, description: description.value || undefined, task: task.value, attrs })
  dayOv.value = undefined
  clear()
  sug.value = undefined
}
/** The field emptied: the text, the task, the values. */
function clear(): void {
  text.value = ''
  attached.value = undefined
  picked.value = {}
}

/** «Запись»: a new recorded event begun with the line's kind and text (the line cleared); stopped on the event itself. */
function record(): void {
  emit('record', { kind: kind.value, label: label.value })
  clear()
}

// ---------- the line's keys (the «@» / «#» list first, while it is open) ----------
const fieldEl = ref<HTMLElement>()
/** Enter adds (Shift+Enter — a new line: the description); Esc clears the field, an empty one is left. */
const LINE_KEYS: Partial<Record<string, (e: KeyboardEvent) => void>> = {
  Enter: (e) => {
    if (e.shiftKey) return
    e.preventDefault()
    submit()
  },
  Escape: (e) => {
    e.stopPropagation()
    if (text.value || attached.value || attrChips.value.length) clear()
    else inp.value?.blur()
  },
}
// the field grows with its lines (up to a few)
function fit(): void {
  const t = inp.value
  if (!t) return
  t.style.height = 'auto'
  t.style.height = `${Math.min(140, t.scrollHeight)}px`
}
watch(text, () => void nextTick(fit))
function onKey(e: KeyboardEvent): void {
  if (!onSugKey(e)) LINE_KEYS[e.key]?.(e)
}

/** Put a text in (a free gap was clicked) and focus — or just focus. */
function focus(prefill?: string): void {
  if (prefill !== undefined) text.value = prefill
  void nextTick(() => {
    inp.value?.focus()
    const n = text.value.length
    inp.value?.setSelectionRange(n, n)
  })
}
/** A range picked on the timeline: written into the line (what is typed in it stays), the line focused. */
function setTime(start: Ms, end: Ms): void {
  putTime(start, end)
  focus()
}
defineExpose({ focus, setTime })
</script>

<template>
  <div class="qa tw:group/qa tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:[transition:border-color_0.12s] tw:[&.focused]:border-accent-line tw:[&.focused]:[box-shadow:0_0_0_3px_var(--accent-soft)]" :class="{ focused }">
    <div class="qrow tw:flex tw:items-center tw:gap-8 tw:pt-8 tw:pr-8 tw:pb-6 tw:pl-8">
      <button ref="kindBtn" class="qk tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:gap-2 tw:w-42 tw:h-34 tw:p-0 tw:border tw:border-(--c) tw:rounded-r2 tw:bg-[color-mix(in_srgb,var(--c)_18%,transparent)] tw:text-data tw:hover:bg-[color-mix(in_srgb,var(--c)_28%,transparent)]" :style="{ '--c': kindColor(kind) }" :title="`Вид события: ${kindLabel(kind)} — выбрать другой`" @mousedown.prevent @click="kindOpen = !kindOpen">
        <Icon :name="kindNow?.icon ?? 'tag'" :size="14" /><Icon name="chevronDown" :size="10" />
      </button>
      <Popover v-model:open="kindOpen" :anchor="kindBtn" :width="210" align-left :chrome="0" class="tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
        <button v-for="k in shownKinds" :key="k.id" class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:not-[&.on]:bg-hover tw:[&.on]:bg-accent/18" :class="{ on: kind === k.id }" @mousedown.prevent @click="pickKind(k.id)">
          <span class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:rounded-r2 tw:text-on-data" :style="{ '--c': k.color, background: 'var(--c)' }"><Icon :name="k.icon" :size="12" :stroke="2.2" /></span>{{ k.label }}
        </button>
      </Popover>
      <div ref="fieldEl" class="qfield tw:flex-1 tw:min-w-0 tw:flex tw:items-start tw:gap-8 tw:min-h-34 tw:py-0 tw:px-10 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:group-[.focused]/qa:border-accent">
        <button class="qclear tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:mt-6 tw:-ml-4 tw:mr-6 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:enabled:text-text tw:hover:enabled:bg-hover tw:disabled:opacity-40" title="Очистить поле (Esc)" :disabled="!text && !attached && !attrChips.length" @mousedown.prevent @click="clear"><Icon name="x" :size="13" /></button>
        <span v-for="a in attrChips" :key="a.id" class="tw:inline-flex tw:items-center tw:gap-4 tw:flex-none tw:h-22 tw:mt-6 tw:pt-0 tw:pr-2 tw:pb-0 tw:pl-7 tw:rounded-r2 tw:bg-(--c)/16 tw:text-data tw:text-[11.5px]" :style="{ '--c': a.color }" :title="`${a.name}: ${a.label}`">
          <Icon name="tag" :size="11" />{{ a.label }}
          <button class="tw:inline-flex tw:p-3 tw:border-0 tw:bg-transparent tw:text-inherit" :title="`Убрать «${a.name}»`" @click="dropAttr(a.id)"><Icon name="x" :size="10" /></button>
        </span>
        <span v-if="attached" class="qchip tw:inline-flex tw:items-center tw:gap-4 tw:flex-none tw:h-22 tw:mt-6 tw:pt-0 tw:pr-2 tw:pb-0 tw:pl-7 tw:rounded-r2 tw:bg-info/16 tw:text-info-fg tw:font-data tw:text-[11.5px]" :title="attached.summary">
          <Icon :name="isOwnTask(attached.key) ? 'checkSquare' : 'jira'" :size="11" />{{ attached.key }}
          <button class="tw:inline-flex tw:p-3 tw:border-0 tw:bg-transparent tw:text-inherit" title="Убрать задачу" @click="attached = undefined"><Icon name="x" :size="10" /></button>
        </span>
        <textarea class="tw:flex-1 tw:min-w-0 tw:h-34 tw:py-8 tw:px-0 tw:border-0 tw:bg-transparent tw:text-[13.5px] tw:leading-[18px] tw:resize-none tw:overflow-auto tw:outline-none"
          ref="inp"
          v-model="text"
          rows="1"
          spellcheck="false"
          placeholder="Что сделано или в планах — время, ABC-123, #вид или проект, завтра… (Shift+Enter — описание)"
          @keydown="onKey"
          @input="updateSug"
          @click="updateSug"
          @focus="focused = true"
          @blur="(focused = false), (sug = undefined)"
        ></textarea>
        <kbd class="tw:flex-none tw:mt-9 tw:py-0 tw:px-5 tw:border tw:border-border-2 tw:rounded-r1 tw:text-dim tw:font-data tw:text-[10.5px]" v-if="!focused && !text">N</kbd>
      </div>
      <TaskSearch :marked="attached ? [attached.key] : []" placeholder="Задача для этой записи" @pick="(t) => (attached = t)">
        <button class="qb tw:inline-flex tw:items-center tw:justify-center tw:w-34 tw:h-34 tw:p-0 tw:text-text-2" title="Задача Jira или своя"><Icon name="jira" :size="14" /></button>
      </TaskSearch>
      <button class="qb qrec tw:inline-flex tw:items-center tw:justify-center tw:w-34 tw:h-34 tw:p-0 tw:text-text-2 tw:hover:text-down-fg" :title="`Запись: новое событие «${kindLabel(kind)}» начнётся сейчас и будет идти само (несколько записей — сколько угодно). Остановить — в меню плашки, в строке ленты или в карточке; в конце рабочего дня останавливается само — см. «Рабочий график»`" @mousedown.prevent @click="record"><Icon name="rec" :size="14" /></button>
      <button class="primary qgo tw:h-34 tw:py-0 tw:px-14" :disabled="!ready" @mousedown.prevent @click="submit">Добавить</button>
    </div>
    <div class="qprev tw:flex tw:items-center tw:gap-8 tw:min-h-28 tw:pt-0 tw:pr-10 tw:pb-7 tw:pl-10 tw:overflow-hidden tw:whitespace-nowrap tw:text-[12px]">
      <template v-if="ready">
        <span class="pv day tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:bg-panel-3 tw:text-text-2 tw:[&.other]:bg-accent-soft tw:[&.other]:text-accent-fg tw:cursor-ns-resize tw:hover:not-focus:[outline:1px_solid_var(--accent-line)] tw:focus:[outline:1px_solid_var(--accent-line)]" :class="{ other: otherDay }" tabindex="0" title="Колесо или стрелки — другой день" @wheel="wheelDay" @keydown="keyDay"><Icon name="calendar" :size="11" />{{ dayText(finalDay) }}</span>
        <span class="pv time tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:bg-panel-3 tw:font-data tw:text-text" :class="{ auto: !timed }" :title="timed ? '' : 'Время не указано — сейчас + 30 мин'">
          <TimeRange :start="range.start" :end="range.end" @change="setRange"><i class="tw:text-muted tw:not-italic" v-if="!timed"> авто</i></TimeRange>
        </span>
        <span class="pv kind tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:bg-panel-3 tw:text-text-2" :style="{ '--c': kindColor(kind) }"><i class="tw:w-8 tw:h-8 tw:rounded-[2px] tw:[background:var(--c)]"></i>{{ kindLabel(kind) }}</span>
        <span v-if="task" class="pv task tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:max-w-340 tw:bg-info/14 tw:text-info-fg tw:font-data tw:[&.unknown]:bg-warn/14 tw:[&.unknown]:text-warn-fg" :class="{ unknown: !task.summary }" :title="task.summary || 'Задача не найдена в списке'">
          <Icon :name="isOwnTask(task.key) ? 'checkSquare' : 'jira'" :size="11" />{{ task.key }}<span v-if="task.summary" class="ts tw:overflow-hidden tw:text-ellipsis tw:font-ui tw:text-text-2">{{ task.summary }}</span>
        </span>
        <span v-for="a in attrChips" :key="a.id" class="pv tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:bg-(--c)/14 tw:text-data" :style="{ '--c': a.color }" :title="a.name"><Icon name="tag" :size="11" />{{ a.label }}</span>
        <span v-if="description" class="pv tw:inline-flex tw:items-center tw:gap-5 tw:flex-none tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:bg-panel-3 tw:text-text-2" :title="description"><Icon name="note" :size="11" />описание</span>
        <span class="pv lbl tw:inline-flex tw:items-center tw:gap-5 tw:h-20 tw:py-0 tw:px-7 tw:rounded-r2 tw:flex-[0_1_auto] tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:bg-transparent tw:text-text">«{{ label }}»</span>
        <span class="grow tw:flex-1"></span>
        <span class="enter tw:flex-none tw:text-dim tw:font-data tw:text-[10.5px]">Enter ⏎</span>
      </template>
      <span v-else class="hint tw:text-dim tw:overflow-hidden tw:text-ellipsis">«ревью ABC-123 14:00-15:00» · «созвон 30м #созвон» · «завтра 10:00 демо» · <b class="tw:text-accent-fg tw:font-data">@</b> задача · <b class="tw:text-accent-fg tw:font-data">#</b> вид, проект · Shift+Enter — описание</span>
    </div>
    <Popover v-model:open="sugOpen" :anchor="fieldEl" :width="420" align-left :chrome="0" max-height="none" :esc="false" class="qa-sug tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop" @mousedown.prevent>
        <button v-for="(it, i) in sug!.items" :key="it.id" class="qs tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:[&.on]:bg-accent-soft tw:hover:enabled:not-[&.on]:bg-hover tw:hover:enabled:border-border-3" :class="{ on: i === active }" @mouseenter="active = i" @click="pickSug(i)">
          <Icon :name="it.icon" :size="13" :class="it.color && 'tw:text-data'" :style="it.color ? { '--c': it.color } : {}" />
          <b class="tw:flex-none tw:font-data tw:text-[12px] tw:font-semibold">{{ it.title }}</b>
          <span v-if="it.sub" class="qss tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:text-text-2">{{ it.sub }}</span>
        </button>
    </Popover>
  </div>
</template>

<style scoped src="./QuickAdd.css"></style>
