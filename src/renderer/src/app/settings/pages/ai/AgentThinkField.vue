<script setup lang="ts">
/**
 * An AI's reasoning setting: the buttons and the JSON its requests get — one choice seen twice. A button pressed — its
 * JSON shown; the JSON edited — the button follows it (another JSON is kept as the person's own for that button).
 * `bad` — the JSON typed cannot be kept (the form does not save).
 */
import { computed, ref, watch } from 'vue'
import { AGENT_PROVIDERS, type AgentProviderId } from '@shared/agent/providers'
import { isOwnThink, THINK_JSON_MAX, thinkText, withoutOwnThink, withThinkText, type ThinkChoice } from '@shared/agent/thinkJson'
import { THINK_MODES, THINK_TITLES, type ThinkMode } from '@shared/agent/workPrefs'
import Icon from '../../../../components/Icon.vue'
import { workPrefs } from '../../../../lib/agent/workFeed'
import ChoiceButtons from '../../ChoiceButtons.vue'

const props = defineProps<{ provider: AgentProviderId }>()
const choice = defineModel<ThinkChoice>({ required: true })
const bad = defineModel<boolean>('bad', { required: true })

const options = computed(() => [{ id: undefined, title: `Как в общих (${THINK_TITLES[workPrefs.value.think].toLowerCase()})` }, ...THINK_MODES.map((id) => ({ id, title: THINK_TITLES[id] }))])
/** The mode in force: this AI's, else the one for all. */
const mode = computed<ThinkMode>(() => choice.value.think ?? workPrefs.value.think)
const kept = computed(() => thinkText(choice.value, props.provider, mode.value))
const text = ref(kept.value)
const error = ref('')
/** The field shows the choice again (what was typed and not kept goes). */
function show(): void {
  text.value = kept.value
  error.value = ''
  bad.value = false
}
watch([kept, () => props.provider], show)

function pick(m: ThinkMode | undefined): void {
  choice.value = { ...choice.value, think: m }
  show()
}
function apply(): void {
  const r = withThinkText(choice.value, props.provider, mode.value, text.value)
  bad.value = 'error' in r
  error.value = 'error' in r ? r.error : ''
  if ('choice' in r) choice.value = r.choice
}
const isOwn = computed(() => isOwnThink(choice.value, mode.value))
const claude = computed(() => AGENT_PROVIDERS[props.provider].protocol === 'claude-code')
const hint = computed(() => (mode.value === 'model' ? 'ничего не добавляется; впишите JSON, чтобы задать своё' : 'у этого подключения готового варианта нет — впишите JSON'))
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-4 tw:text-[12px] tw:text-muted">
    Рассуждения модели
    <ChoiceButtons :model-value="choice.think" :options="options" @update:model-value="pick" />
    <label class="tw:flex tw:flex-col tw:gap-4" :title="claude ? 'Настройки Claude Code на время хода (как в его settings.json)' : 'Поля добавляются в тело каждого запроса к модели'">
      <span class="tw:flex tw:items-center tw:gap-6 tw:h-20 tw:whitespace-nowrap">
        <span class="tw:min-w-0 tw:truncate">{{ claude ? 'JSON настроек Claude Code' : 'JSON в запросе' }}{{ isOwn ? ' · свой' : '' }}</span>
        <button v-if="isOwn" type="button" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0" title="Вернуть готовый JSON" @click.prevent="choice = withoutOwnThink(choice, mode)"><Icon name="x" :size="10" /></button>
      </span>
      <textarea v-model="text" rows="5" :maxlength="THINK_JSON_MAX" spellcheck="false" class="tw:font-data" :placeholder="hint" @change="apply" />
    </label>
    <span v-if="error" class="tw:text-down-fg">{{ error }}</span>
  </div>
</template>
