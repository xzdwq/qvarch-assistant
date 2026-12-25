<script setup lang="ts">
/** The values a preset asks for ({{?name}}, ask(…)): the command as it comes out, a field for each, then it goes on. */
import { computed, ref, watch } from 'vue'
import { commandPieces } from '@shared/terminalPresets'
import Icon from '../../components/Icon.vue'
import { useTermView } from './termViewContext'

const { asking, submitAsk } = useTermView().runner
/** The passwords are shown as typed (else as dots); off again for the next preset. */
const shown = ref(false)
watch(asking, () => (shown.value = false))

/** The command with what is typed so far: a field not filled — its name. */
const pieces = computed(() => {
  const a = asking.value
  if (!a) return []
  const byLabel = new Map(a.fields.map((f) => [f.label, f]))
  return commandPieces(a.preset.cmd).map((p) => {
    const f = p.field === undefined ? undefined : byLabel.get(p.field)
    if (!f) return { text: p.text }
    if (!f.value) return { text: f.label, look: 'tw:text-warn-fg' }
    return { text: f.secret && !shown.value ? '•'.repeat(f.value.length) : f.value, look: 'tw:text-accent-fg' }
  })
})
const ready = computed(() => !asking.value?.fields.some((f) => f.required && !f.value))
</script>

<template>
      <div v-if="asking" class="tq-back tw:fixed tw:inset-0 tw:z-1500 tw:flex tw:justify-center tw:items-start tw:pt-[12vh] tw:bg-scrim" @mousedown.self="asking = undefined">
        <form class="tq tw:flex tw:flex-col tw:gap-10 tw:w-[min(560px,calc(100vw-32px))] tw:max-h-[76vh] tw:overflow-y-auto tw:pt-14 tw:pr-16 tw:pb-16 tw:pl-16 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:[box-shadow:var(--shadow-pop-edge)]" @submit.prevent="submitAsk" @keydown.esc="asking = undefined">
          <div class="cap">{{ asking.preset.name }}</div>
          <pre class="tw:flex-none tw:m-0 tw:py-8 tw:px-10 tw:max-h-[30vh] tw:overflow-y-auto tw:rounded-r2 tw:bg-bg tw:text-text tw:font-data tw:text-[12.5px] tw:whitespace-pre-wrap tw:wrap-anywhere"><span v-for="(p, i) in pieces" :key="i" :class="p.look">{{ p.text }}</span></pre>
          <label v-for="(f, i) in asking.fields" :key="f.label" class="tqf tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px]">{{ f.label }}
            <span class="tw:flex tw:items-center tw:gap-6">
              <input class="tw:flex-1 tw:min-w-0 tw:font-data tw:text-[12.5px]" v-model="f.value" :type="f.secret && !shown ? 'password' : 'text'" :autofocus="i === 0" autocomplete="off" spellcheck="false" />
              <button v-if="f.secret" type="button" class="tw:inline-flex tw:flex-none tw:p-5 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text" :title="shown ? 'Скрыть' : 'Показать'" @click="shown = !shown"><Icon :name="shown ? 'eyeOff' : 'eye'" :size="13" /></button>
            </span>
          </label>
          <div class="tqb tw:flex tw:gap-8"><button type="submit" class="primary" :disabled="!ready">{{ asking.preset.run ? 'Выполнить' : 'Вставить' }}</button><button type="button" @click="asking = undefined">Отмена</button></div>
        </form>
      </div>
</template>
