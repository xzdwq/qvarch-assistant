<script setup lang="ts">
/** The search line opened: its labels and field in the header, what is found — under it. */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SearchPick, SearchRow as Row } from '@shared/search/rows'
import Icon from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import type { Placement } from '../../lib/usePopover'
import SearchRow from './SearchRow.vue'
import { useSearch } from './useSearch'

/** `back` — left with nothing picked: the focus goes back where it was. */
const emit = defineEmits<{ text: [width: number]; close: [back: boolean] }>()
const s = useSearch(() => emit('close', false))
const { text, labels, groups, current, behind, busy, said, asks, error, nothing } = s
const root = ref<HTMLElement>()
const field = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const open = ref(true)
watch(open, (on) => on || emit('close', false))
onMounted(() => field.value?.focus())
// the window left — another program, a page of the browser: closed as by a press outside (the menu itself, when it stands
// over a page, takes the keyboard as it is pressed: it gives it back; what is being done — is done first)
const onBlur = async (): Promise<void> => {
  if (!(await window.qa.popLayerYields()) && !document.hasFocus() && !busy.value) emit('close', false)
}
window.addEventListener('blur', onBlur)
onBeforeUnmount(() => window.removeEventListener('blur', onBlur))
defineExpose({ focus: () => field.value?.select() })

// ---------- the line grows with what is in it ----------
const LABEL_MAX = 180
const LABEL_AROUND = 42
const pen = document.createElement('canvas').getContext('2d')
function widthOf(words: string): number {
  if (!pen || !field.value) return 0
  pen.font = getComputedStyle(field.value).font
  return pen.measureText(words).width
}
watch([text, labels], () => emit('text', widthOf(text.value) + labels.value.reduce((sum, l) => sum + Math.min(LABEL_MAX, widthOf(l.title) + LABEL_AROUND), 0)))

// ---------- the menu: under the line, in its middle, wide enough for a row ----------
const MENU = { least: 600, tall: 600, gap: 5, edge: 10 }
const place: Placement = ({ rect }) => {
  const width = Math.min(Math.max(rect.width, MENU.least), window.innerWidth - 2 * MENU.edge)
  const left = Math.min(Math.max(MENU.edge, rect.left + rect.width / 2 - width / 2), window.innerWidth - MENU.edge - width)
  const top = rect.bottom + MENU.gap
  return { style: { left: `${left}px`, top: `${top}px`, width: `${width}px`, maxHeight: `${Math.min(MENU.tall, window.innerHeight - top - MENU.edge)}px`, zIndex: '5000' } }
}
watch(current, () => void nextTick(() => list.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })))

/** Along the row — with the caret at the text's end (else, and with Shift, the arrows are the text's); not done — the caret's. */
const caretAtEnd = () => field.value?.selectionStart === text.value.length && field.value.selectionEnd === text.value.length
const along = (e: KeyboardEvent, by: 1 | -1): false | undefined => (!e.shiftKey && caretAtEnd() && s.along(by) ? undefined : false)
/** What a key does (false — nothing: it is the field's). */
const KEYS: Record<string, (e: KeyboardEvent) => unknown> = {
  ArrowDown: () => s.step(1),
  ArrowUp: () => s.step(-1),
  ArrowRight: (e) => along(e, 1),
  ArrowLeft: (e) => along(e, -1),
  Enter: (e) => e.repeat || s.enter(),
  Tab: () => s.narrow(),
  Escape: () => s.stop() || emit('close', true),
}
function onKey(e: KeyboardEvent): void {
  if (e.isComposing) return
  if (e.key === 'Backspace' && !text.value && labels.value.length) return s.dropLabel()
  const act = KEYS[e.key]
  if (!act || e.ctrlKey || e.altKey || e.metaKey) return
  if (act(e) === false) return
  e.preventDefault()
  e.stopPropagation()
}
/** What Enter does with the row picked. */
const ENTER: Record<SearchPick['do'], (r: Row) => string> = {
  feature: () => 'открыть',
  thing: () => 'открыть',
  label: (r) => (r.choices ? 'применить' : r.label?.plan ? 'указать значение' : 'искать внутри'),
  plan: (r) => r.verb ?? 'выполнить',
  fold: (r) => (s.isOpen(r) ? 'свернуть' : 'раскрыть'),
}
/** What → leads to from the row (none — nothing goes on from it). */
const inside = (r: Row): string | undefined => (!s.isLed(r) ? undefined : r.fill !== undefined ? 'считать дальше' : s.labelOf(r)?.plan ? 'дальше' : 'искать внутри')
</script>

<template>
  <div ref="root" class="tw:flex tw:items-center tw:gap-5 tw:w-full tw:h-full tw:px-7 tw:border tw:border-accent tw:rounded-r2 tw:bg-field tw:overflow-hidden" @mousedown.self.prevent>
    <Icon name="search" :size="13" class="tw:flex-none tw:text-muted" />
    <button v-for="l in labels" :key="l.id" type="button" class="tw:inline-flex tw:items-center tw:gap-4 tw:min-w-0 tw:max-w-180 tw:h-18 tw:py-0 tw:px-5 tw:cursor-pointer tw:border-0 tw:rounded-[4px] tw:bg-accent-soft tw:text-accent-fg tw:text-[11px] tw:whitespace-nowrap" :title="`${l.title} — убрать`" @mousedown.prevent @click="s.dropLabel(l.id)">
      <Icon :name="l.icon" :size="11" class="tw:flex-none" /><span class="tw:truncate">{{ l.title }}</span><Icon name="x" :size="9" class="tw:flex-none" />
    </button>
    <input ref="field" v-model="text" data-dictation="other" type="text" spellcheck="false" role="combobox" aria-expanded="true" aria-label="Поиск по всему приложению" class="tw:[&&]:flex-1 tw:[&&]:min-w-60 tw:[&&]:h-full tw:[&&]:p-0 tw:[&&]:border-0 tw:[&&]:bg-transparent tw:[&&]:shadow-none tw:[&&]:outline-none tw:[&&]:text-[12.5px] tw:text-text" :placeholder="asks" @keydown="onKey" />
    <Popover v-model:open="open" :anchor="root" :place="place" :esc="false" class="tw:flex tw:flex-col tw:bg-pop tw:border tw:border-border-2 tw:rounded-r3 tw:shadow-pop tw:overflow-hidden" @mousedown.prevent>
      <div ref="list" role="listbox" class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:p-4">
        <p v-if="error" class="tw:m-0 tw:py-6 tw:px-10 tw:text-[12px] tw:text-down-fg">{{ error }}</p>
        <p v-if="nothing" class="tw:m-0 tw:py-6 tw:px-10 tw:text-[12px] tw:text-muted">Ничего не найдено</p>
        <p v-if="!groups.length && !nothing && !error && !text && labels.length" class="tw:m-0 tw:py-6 tw:px-10 tw:text-[12px] tw:text-muted">{{ asks }} — введите и нажмите Enter</p>
        <p v-if="!groups.length && !nothing && !error && !text && !labels.length" class="tw:m-0 tw:py-6 tw:px-10 tw:text-[12px] tw:text-muted">Данные, разделы, настройки и действия: «новая заметка», «тема», «браузер», адрес сайта, пример «15% от 2000»</p>
        <div v-for="g in groups" :key="g.key" role="group" :aria-label="g.title">
          <div class="tw:pt-6 tw:pb-3 tw:px-10 tw:font-data tw:text-[10px] tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-dim tw:truncate">{{ g.title }}</div>
          <SearchRow v-for="r in g.rows" :key="r.key" :row="r" :selected="r.key === current?.key" :variant="s.variantOf(r)" :open="s.isOpen(r)" :inside="inside(r)" @point="s.point(r)" @pick="s.pick(r, $event)" @inside="s.narrow(r)" />
        </div>
      </div>
      <div class="tw:flex-none tw:flex tw:gap-12 tw:py-5 tw:px-14 tw:border-t tw:border-t-border tw:text-[11px] tw:text-dim tw:whitespace-nowrap tw:overflow-hidden">
        <span v-if="busy">Выполняется… Esc — остановить</span>
        <span v-else-if="said" class="tw:text-up-fg tw:truncate">{{ said }}</span>
        <template v-if="!busy && !said && current">
          <span>Enter — {{ ENTER[current.pick.do](current) }}</span>
          <span v-if="current.choices">← → — варианты</span>
          <span v-if="inside(current)">{{ current.choices ? 'Tab' : '→' }} — {{ inside(current) }}</span>
        </template>
        <span v-if="!busy && !said && labels.length && !text">← — назад</span>
        <span v-if="!busy && !said">Esc — закрыть</span>
        <span v-if="behind" class="tw:ml-auto tw:truncate">Индекс обновляется — найдено может быть не всё</span>
      </div>
    </Popover>
  </div>
</template>
