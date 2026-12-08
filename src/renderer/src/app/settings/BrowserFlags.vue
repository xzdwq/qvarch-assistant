<script setup lang="ts">
/**
 * Settings · the browser's processes: the pages' sandbox (off when the system's protection does not let it start) and
 * Chromium's switches — the presets (a line each) and one's own lines; the switches go on at the next start.
 */
import { computed, ref } from 'vue'
import type { BrowserSettings } from '@shared/browser'
import { hasSwitchLine, parseSwitches, SWITCH_PRESETS, switchesKey, withSwitchLine } from '@shared/browser/chromeSwitches'

const props = defineProps<{ settings: BrowserSettings }>()
const emit = defineEmits<{ patch: [patch: Partial<BrowserSettings>] }>()

/** The switches the app runs with now (the saved ones differ — a restart puts them on). */
const atStart = ref<string>()
void window.qa.browser('switchesAtStart').then((v) => (atStart.value = v))
const needsRestart = computed(() => atStart.value !== undefined && switchesKey(atStart.value) !== switchesKey(props.settings.switches))
const bad = computed(() => parseSwitches(props.settings.switches).bad)

/** The lines being typed (saved when the field is left). */
const draft = ref<string>()
const shown = computed(() => draft.value ?? props.settings.switches)
function saveDraft(): void {
  if (draft.value !== undefined && draft.value !== props.settings.switches) emit('patch', { switches: draft.value })
  draft.value = undefined
}
const togglePreset = (line: string, on: boolean) => emit('patch', { switches: withSwitchLine(props.settings.switches, line, on) })

const SWITCH_ROW = 'switch tw:flex-row tw:items-center tw:justify-between tw:gap-10 tw:py-5 tw:px-0 tw:text-text tw:text-[13px] tw:cursor-pointer tw:flex'
const SWITCH_BOX =
  "tw:appearance-none tw:flex-none tw:relative tw:w-32 tw:h-18 tw:m-0 tw:rounded-[4px] tw:bg-white/14 tw:cursor-pointer tw:[transition:background_0.2s] tw:checked:bg-accent tw:after:content-[''] tw:after:absolute tw:after:top-2 tw:after:left-2 tw:after:w-14 tw:after:h-14 tw:after:rounded-[50%] tw:after:bg-text-hi tw:after:[transition:transform_0.2s_cubic-bezier(0.32,0.72,0,1)] tw:checked:after:[transform:translateX(14px)]"
const NOTE = 'muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]'
</script>

<template>
  <h3 class="tw:mt-26 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Процессы и флаги Chromium</h3>
  <div class="tw:flex tw:flex-col tw:max-w-420 tw:mt-10">
    <label :class="SWITCH_ROW"><input :class="SWITCH_BOX" type="checkbox" :checked="settings.pageSandbox" @change="emit('patch', { pageSandbox: ($event.target as HTMLInputElement).checked })" /><span class="tw:-order-1">Страницы в песочнице</span></label>
  </div>
  <p :class="NOTE">Песочница Chromium отделяет сайт от компьютера. Если антивирус или контроль приложений не дают её процессу запуститься (страница сразу «падает»), выключите: страницы будут работать как само окно приложения. Действует для страниц, открытых после переключения; уже открытые — после «Перезапустить» или перезапуска приложения.</p>
  <div class="tw:flex tw:flex-col tw:max-w-420">
    <label v-for="p in SWITCH_PRESETS" :key="p.line" :class="SWITCH_ROW" :title="`${p.hint}\n${p.line}`">
      <input :class="SWITCH_BOX" type="checkbox" :checked="hasSwitchLine(settings.switches, p.line)" @change="togglePreset(p.line, ($event.target as HTMLInputElement).checked)" />
      <span class="tw:-order-1 tw:min-w-0 tw:truncate">{{ p.title }}</span>
    </label>
  </div>
  <label class="tw:flex tw:flex-col tw:gap-4 tw:mt-10 tw:text-[12px] tw:text-muted">
    Флаги (по одному в строке)
    <textarea
      class="tw:w-full tw:min-h-64 tw:resize-y tw:font-data tw:text-[12px] tw:leading-[1.5]"
      :value="shown"
      rows="3"
      spellcheck="false"
      placeholder="--disable-gpu&#10;--enable-features=…"
      @input="draft = ($event.target as HTMLTextAreaElement).value"
      @change="saveDraft"
    ></textarea>
  </label>
  <p v-if="bad.length" class="small tw:mt-4 tw:mb-0 tw:text-[12px] tw:text-down-fg">Не флаги (пропускаются): {{ bad.join(' ') }}</p>
  <p v-if="needsRestart" class="small tw:mt-4 tw:mb-0 tw:text-[12px] tw:text-warn-fg">Флаги сохранены — вступят в силу после перезапуска приложения.</p>
  <p :class="NOTE" class="tw:mt-4">Флаги командной строки Chromium — для всего приложения, при его запуске. Строка с «#» — комментарий. Неизвестный Chromium флаг просто не действует; если после флага приложение не запускается, уберите его из <code>data/browser.json</code> (поле <code>switches</code>).</p>
</template>
