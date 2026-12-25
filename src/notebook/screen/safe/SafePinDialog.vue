<script setup lang="ts">
/**
 * A PIN of the safe asked for: a new document (its name; under the safe's PIN or its own), an opened document's PIN
 * changed, the safe's own PIN set or changed. A PIN known already is typed once, a new one — twice.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { remoteError } from '@shared/remoteError'
import { isSafePinUsed, PIN_LENGTH, pinError, SAFE_PINS, type SafePinKind } from '@shared/safe/safe'
import { createSafeDoc, setCommonPin, setSafePin } from '@nb/workspace/safeDocs'
import { safeHasPin, safeList } from '@nb/workspace/safeTitles'
import Icon from '@renderer/components/Icon.vue'
import { SAFE_PIN_TITLE } from './pinTitles'

const props = defineProps<{ what: 'new' | 'doc' | 'safe'; id?: string }>()
const emit = defineEmits<{ close: [] }>()
const title = ref('')
const kind = ref<SafePinKind>(props.what === 'doc' ? 'own' : 'common')
const pins = ref({ current: '', pin: '', again: '' })
const shown = ref(false)
const busy = ref(false)
const failed = ref('')
const form = ref<HTMLFormElement>()
const focusFirst = () => void nextTick(() => form.value?.querySelector('input')?.focus())
onMounted(focusFirst)
watch(kind, () => {
  pins.value = { current: '', pin: '', again: '' }
  failed.value = ''
})

const KIND_LABEL: Record<SafePinKind, string> = { common: SAFE_PIN_TITLE.common, own: 'Свой ПИН' }
/** The safe's PIN is typed as a known one: it is set, and a document takes it. */
const known = computed(() => props.what !== 'safe' && kind.value === 'common' && safeHasPin.value)
/** The safe's PIN is being changed while documents open by it: the current one proves it is ours to change. */
const proven = computed(() => props.what === 'safe' && isSafePinUsed(safeList.value))
type PinField = keyof typeof pins.value
const fields = computed<Array<{ id: PinField; label: string }>>(() => [
  ...(proven.value ? [{ id: 'current' as const, label: 'Текущий ПИН' }] : []),
  { id: 'pin', label: known.value ? 'ПИН сейфа' : proven.value ? 'Новый ПИН' : 'ПИН' },
  ...(known.value ? [] : [{ id: 'again' as const, label: 'Ещё раз' }]),
])
const problem = computed(() => (proven.value && pinError(pins.value.current)) || pinError(pins.value.pin, known.value ? undefined : pins.value.again))
/** Said once every field is full (not while the first is being typed). */
const said = computed(() => failed.value || (fields.value.every((f) => pins.value[f.id].length === PIN_LENGTH) ? problem.value : ''))
const hint = computed(() => {
  if (known.value) return 'Документ будет открываться ПИН сейфа.'
  if (proven.value) return 'Все документы под ПИН сейфа будут открываться новым.'
  if (props.what === 'safe' || kind.value === 'common') return `У сейфа ${safeHasPin.value ? 'будет новый' : 'ещё нет'} ПИН: задайте ${PIN_LENGTH} цифры. Забытый ПИН не восстановить.`
  return `${PIN_LENGTH} цифры только для этого документа. Забытый ПИН не восстановить.`
})
const HEAD = { new: 'Новый документ в Сейфе', doc: 'ПИН документа', safe: 'ПИН сейфа' } as const

function onInput(id: PinField, e: Event): void {
  const el = e.target as HTMLInputElement
  pins.value[id] = el.value = el.value.replace(/\D/g, '').slice(0, PIN_LENGTH)
  failed.value = ''
}
function send(): Promise<void> {
  const { pin, current } = pins.value
  switch (props.what) {
    case 'new':
      return createSafeDoc(title.value, { kind: kind.value, pin })
    case 'doc':
      return setSafePin(props.id ?? '', { kind: kind.value, pin })
    case 'safe':
      return setCommonPin(pin, proven.value ? current : undefined)
  }
}
async function submit(): Promise<void> {
  if (problem.value || busy.value) return
  busy.value = true
  try {
    await send()
    emit('close')
  } catch (e) {
    failed.value = remoteError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="tw:fixed tw:inset-0 tw:z-1500 tw:flex tw:justify-center tw:items-start tw:pt-[14vh] tw:bg-scrim" @mousedown.self="emit('close')">
      <form ref="form" class="tw:flex tw:flex-col tw:gap-10 tw:w-[min(420px,calc(100vw-32px))] tw:p-16 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:[box-shadow:var(--shadow-pop-edge)]" @submit.prevent="submit" @keydown.esc.stop="emit('close')">
        <div class="cap tw:flex tw:items-center tw:gap-6"><Icon name="lock" :size="12" />{{ HEAD[what] }}</div>
        <label v-if="what === 'new'" class="tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px]">Название<input v-model="title" spellcheck="false" placeholder="Без названия" title="Название видно в списке без ПИН" /></label>
        <div v-if="what !== 'safe'" class="tw:flex tw:p-2 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-bg">
          <button v-for="k in SAFE_PINS" :key="k" type="button" class="tw:flex-1 tw:h-26 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:text-[12.5px] tw:whitespace-nowrap tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg" :class="{ on: kind === k }" @click="kind = k">{{ KIND_LABEL[k] }}</button>
        </div>
        <div class="tw:flex tw:items-end tw:gap-8">
          <label v-for="f in fields" :key="f.id" class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap">{{ f.label }}<input class="tw:w-full tw:font-data tw:text-center tw:tracking-[0.3em]" :type="shown ? 'text' : 'password'" inputmode="numeric" autocomplete="off" :maxlength="PIN_LENGTH" :value="pins[f.id]" @input="onInput(f.id, $event)" /></label>
          <button type="button" class="tw:flex-none tw:inline-flex tw:p-7 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text" :title="shown ? 'Скрыть ПИН' : 'Показать ПИН'" @click="shown = !shown"><Icon :name="shown ? 'eyeOff' : 'eye'" :size="14" /></button>
        </div>
        <p class="tw:m-0 tw:text-[11.5px]" :class="said ? 'tw:text-down-fg' : 'tw:text-muted'">{{ said || hint }}</p>
        <div class="tw:flex tw:gap-8"><button type="submit" class="primary" :disabled="!!problem || busy">{{ what === 'new' ? 'Создать' : 'Сохранить' }}</button><button type="button" @click="emit('close')">Отмена</button></div>
      </form>
    </div>
  </Teleport>
</template>
