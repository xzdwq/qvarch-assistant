<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { activeFields, formErrors, formResult, formValues, shownValue, type FormValues } from '@shared/extensions/extForm'
import { answerForm, shownForm } from '../../lib/extForms'
import { useEscLayer } from '../../lib/usePopover'
import { FIELD_VIEWS } from './fieldViews'

/**
 * A browser extension's window with fields (`ext.app.ui.form`): what it is about to do, checked and corrected by the
 * person. Enter accepts (in a text of many lines — Ctrl+Enter), Esc cancels; several — one after another. Over
 * everything, whatever section is open.
 */
/** Enter this soon after the form came was meant for what the person was typing in before it. */
const ENTER_AFTER_MS = 400

const cur = computed(() => shownForm.value?.form)
const values = ref<FormValues>({})
/** «ОК» was pressed: what is wrong is said from now on. */
const tried = ref(false)
const errors = computed(() => (cur.value ? formErrors(cur.value.spec, values.value) : {}))
/** The fields that count now (the others wait for a field above them). */
const active = computed(() => (cur.value ? activeFields(cur.value.spec, values.value) : new Set<string>()))
const panel = ref<HTMLElement>()
let shownAt = 0
let before: HTMLElement | null = null

watch(
  () => cur.value?.n,
  async (n, was) => {
    if (n === undefined) {
      // (the typing goes back where it was)
      if (before?.isConnected) before.focus({ preventScroll: true })
      before = null
      return
    }
    if (was === undefined) before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    values.value = formValues(cur.value!.spec)
    tried.value = false
    shownAt = Date.now()
    await nextTick()
    const fields = panel.value?.querySelectorAll<HTMLElement>('.fields :is(input:not([type=checkbox]), textarea, select)') ?? []
    const first = [...fields].find((e) => e.checkVisibility() && !e.closest('[inert]'))
    // (nothing to type in — the window itself, not «ОК»: a key meant for elsewhere must not press it)
    ;(first ?? panel.value)?.focus({ preventScroll: true })
    if (first instanceof HTMLInputElement) first.select()
  },
)

function accept(): void {
  tried.value = true
  if (Object.keys(errors.value).length) return
  // (plain data: it goes to the extension's process)
  answerForm(JSON.parse(JSON.stringify(formResult(cur.value!.spec, values.value))) as FormValues)
}
// (Esc: a menu over the form first, then the form; nothing under it hears the key)
useEscLayer(
  computed(() => !!cur.value),
  () => answerForm(null),
)
/** Enter accepts; a field that took the key for itself (its own list) — not yet. */
function onKey(e: KeyboardEvent): void {
  const at = e.target
  if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || at instanceof HTMLButtonElement) return
  if (at instanceof HTMLTextAreaElement && !e.ctrlKey) return
  e.preventDefault()
  if (!e.repeat && Date.now() - shownAt >= ENTER_AFTER_MS) accept()
}
/** The focus is nowhere (a menu of the form closed): the key is the form's all the same. */
const onLooseKey = (e: KeyboardEvent) => cur.value && e.target === document.body && onKey(e)
onMounted(() => window.addEventListener('keydown', onLooseKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onLooseKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="cur" class="tw:fixed tw:inset-0 tw:z-1550 tw:flex tw:items-start tw:justify-center tw:pt-[10vh] tw:bg-scrim">
      <div :key="cur.n" ref="panel" role="dialog" aria-modal="true" tabindex="-1" class="ext-form tw:outline-none tw:flex tw:flex-col tw:gap-12 tw:w-[min(500px,calc(100vw-32px))] tw:max-h-[80vh] tw:box-border tw:pt-12 tw:px-16 tw:pb-16 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:text-text tw:text-[13px] tw:[box-shadow:var(--shadow-pop-edge)]" @keydown.stop="onKey">
        <div class="tw:flex tw:items-baseline tw:gap-12 tw:min-w-0">
          <b class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text-hi tw:text-[14px]" :title="cur.spec.title">{{ cur.spec.title }}</b>
          <span class="tw:flex-none tw:max-w-[45%] tw:truncate tw:text-muted tw:text-[11.5px]" title="Расширение, которое показало это окно">{{ cur.name }}</span>
        </div>
        <div class="fields tw:flex tw:flex-col tw:gap-10 tw:min-h-0 tw:overflow-x-hidden tw:overflow-y-auto">
          <p v-if="cur.spec.text" class="tw:m-0 tw:text-text-2 tw:leading-[1.45] tw:whitespace-pre-wrap tw:[overflow-wrap:anywhere]">{{ cur.spec.text }}</p>
          <div v-for="f in cur.spec.fields" v-show="active.has(f.id) || f.whenNot === 'disable'" :key="f.id" :inert="!active.has(f.id)" class="tw:inert:opacity-50 tw:grid tw:grid-cols-[120px_minmax(0,1fr)] tw:items-start tw:gap-x-10" :data-field="f.id">
            <span class="tw:truncate tw:leading-[28px] tw:text-muted tw:text-[12px]" :title="f.label">{{ f.label }}<i v-if="f.required" class="tw:not-italic tw:text-accent-fg" title="Обязательное поле"> *</i></span>
            <div class="tw:min-w-0">
              <component :is="FIELD_VIEWS[f.type].view" :model-value="shownValue(f, values[f.id], active.has(f.id))" @update:model-value="values[f.id] = $event" v-bind="FIELD_VIEWS[f.type].withField ? { field: f } : {}" />
              <p v-if="tried && errors[f.id]" class="err tw:mt-3 tw:mb-0 tw:text-down-fg tw:text-[11.5px]">{{ errors[f.id] }}</p>
              <p v-else-if="f.hint" class="tw:mt-3 tw:mb-0 tw:text-muted tw:text-[11.5px] tw:leading-[1.4]">{{ f.hint }}</p>
            </div>
          </div>
        </div>
        <div class="tw:flex tw:items-center tw:gap-8">
          <span v-if="shownForm?.after" class="tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap">Ещё окон: {{ shownForm.after }}</span>
          <span class="tw:flex-1"></span>
          <button type="button" class="cancel tw:flex-none tw:whitespace-nowrap" @click="answerForm(null)">Отмена</button>
          <button type="button" class="primary tw:min-w-0 tw:truncate" @click="accept">{{ cur.spec.ok }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
