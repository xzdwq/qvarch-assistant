<script setup lang="ts">
/**
 * The rules a dictated text is made by before it is put in: find (a regular expression) → replace, where; then the
 * places — the language spoken in each, and what the rules make there of a line to try. A change of a field counts once
 * it is left (`change`).
 */
import { computed, ref } from 'vue'
import { shortId } from '@shared/id'
import { DICTATION_AREAS, DICTATION_RULE_PRESETS, dictationRuleProblem, formatDictated, type DictationArea, type DictationLanguages, type DictationRule } from '@shared/voice/dictationRules'
import { SPEECH_LANGUAGES } from '@shared/voice/speechModels'
import FilterMenu from '@renderer/components/FilterMenu.vue'
import Icon from '@renderer/components/Icon.vue'
import MenuButton, { type MenuItem } from '@renderer/components/MenuButton.vue'

defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ change: [] }>()
const rules = defineModel<DictationRule[]>({ required: true })
const languages = defineModel<DictationLanguages>('languages', { required: true })

function add(from: Pick<DictationRule, 'find' | 'replace' | 'ignoreCase'>): void {
  rules.value = [...rules.value, { id: shortId(), on: true, areas: [], find: from.find, replace: from.replace, ignoreCase: from.ignoreCase }]
  emit('change')
}
function remove(id: string): void {
  rules.value = rules.value.filter((r) => r.id !== id)
  emit('change')
}
/** One place up: the rules go top to bottom. */
function up(i: number): void {
  const list = [...rules.value]
  list.splice(i - 1, 0, ...list.splice(i, 1))
  rules.value = list
  emit('change')
}
function setAreas(r: DictationRule, ids: string[]): void {
  r.areas = ids as DictationArea[]
  emit('change')
}
/** The one place by its name, more — only counted by the button (so the rows stay in columns). */
const areasLabel = (r: DictationRule) => (r.areas.length > 1 ? 'Места' : (DICTATION_AREAS.find((a) => a.id === r.areas[0])?.label ?? 'Везде'))
const areasTitle = (r: DictationRule) => `Где действует: ${DICTATION_AREAS.filter((a) => r.areas.includes(a.id)).map((a) => a.label).join(', ') || 'везде'}`
const addItems = computed<MenuItem[]>(() => [
  { label: 'Своё правило', icon: 'regex', run: () => add({ find: '', replace: '', ignoreCase: true }) },
  ...DICTATION_RULE_PRESETS.map((p, i) => ({ label: p.label, separated: !i, title: `${p.find} → ${p.replace || 'пусто'}`, run: () => add(p) })),
])

const sample = ref('Привет, это проверка. Завтра в десять отчёт.')
const results = computed(() => DICTATION_AREAS.map((a) => ({ ...a, text: formatDictated(sample.value, rules.value, a.id) })))

const FIELD = 'tw:min-w-0 tw:h-28 tw:py-0 tw:px-8 tw:font-data tw:text-[12px]'
const ICON = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:disabled:opacity-35 tw:[&.on]:text-accent-fg'
const HELP = 'Замена: $1, $& — найденное; \\n — перенос строки (в терминале и адресе станет пробелом); \\l и \\u — следующая буква маленькая или большая; \\L…\\E и \\U…\\E — весь кусок'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6 tw:min-w-0" data-dictation-rules>
    <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
      <span class="tw:min-w-0 tw:truncate" :title="HELP">Правила для текста диктовки: найти регулярным выражением и заменить всё, сверху вниз</span>
      <MenuButton label="Добавить" icon="plus" title="Добавить правило" :items="addItems" :width="270" :disabled="disabled" class="tw:ml-auto" />
    </div>
    <div v-for="(r, i) in rules" :key="r.id" class="tw:flex tw:items-center tw:gap-6 tw:min-w-0" :class="{ 'tw:opacity-50': !r.on }">
      <input v-model="r.on" type="checkbox" class="tw:flex-none" :disabled="disabled" title="Правило действует" aria-label="Правило действует" @change="emit('change')" />
      <input v-model="r.find" :class="[FIELD, { 'tw:border-down': !!dictationRuleProblem(r) }]" class="tw:flex-[3]" :disabled="disabled" spellcheck="false" placeholder="Найти" aria-label="Найти" :title="dictationRuleProblem(r) ?? 'Регулярное выражение'" @change="emit('change')" />
      <button type="button" :class="[ICON, { on: !r.ignoreCase }]" class="tw:font-data tw:text-[12px]" :disabled="disabled" :title="r.ignoreCase ? 'Регистр не важен' : 'Регистр учитывается'" :aria-pressed="!r.ignoreCase" aria-label="Учитывать регистр" @click="((r.ignoreCase = !r.ignoreCase), emit('change'))">Aa</button>
      <input v-model="r.replace" :class="FIELD" class="tw:flex-[2]" :disabled="disabled" spellcheck="false" placeholder="Заменить на (пусто — убрать)" aria-label="Заменить на" :title="HELP" @change="emit('change')" />
      <FilterMenu class="tw:flex-none tw:w-194" :label="areasLabel(r)" icon="layers" :title="areasTitle(r)" :options="DICTATION_AREAS" :model-value="r.areas" @update:model-value="(ids) => setAreas(r, ids)" />
      <button type="button" :class="ICON" :disabled="disabled || !i" title="Выше — применяется раньше" aria-label="Выше" @click="up(i)"><Icon name="arrowUp" :size="13" /></button>
      <button type="button" :class="ICON" :disabled="disabled" title="Удалить правило" aria-label="Удалить правило" @click="remove(r.id)"><Icon name="trash" :size="13" /></button>
    </div>
    <div class="tw:grid tw:grid-cols-[auto_auto_minmax(0,1fr)] tw:items-center tw:gap-x-12 tw:gap-y-4 tw:mt-4">
      <span>Место</span>
      <span title="Модель слушает только этот язык: сказанное на другом может не распознаться">Язык</span>
      <input v-if="rules.length" v-model="sample" :class="FIELD" placeholder="Фраза для проверки правил" aria-label="Фраза для проверки правил" />
      <span v-else></span>
      <template v-for="a in results" :key="a.id">
        <span class="tw:text-text">{{ a.label }}</span>
        <select v-model="languages[a.id]" :disabled="disabled" :aria-label="`Язык: ${a.label}`" @change="emit('change')">
          <option value="">Общий</option>
          <option v-for="l in SPEECH_LANGUAGES" :key="l.id" :value="l.id">{{ l.label }}</option>
        </select>
        <span class="tw:px-8 tw:font-data tw:text-text tw:truncate" :title="a.text">{{ rules.length ? a.text.replaceAll('\n', ' ⏎ ') : '' }}</span>
      </template>
    </div>
  </div>
</template>
