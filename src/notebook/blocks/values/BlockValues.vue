<script setup lang="ts">
/**
 * «Значения заметки» (```values): another note run (its text never changed — only its results) or its last results
 * taken; its values under this block's name. The note, how it is taken, the names it gave.
 */
import { computed } from 'vue'
import { files } from '@nb/workspace/vaultTreeStore'
import Icon from '@renderer/components/Icon.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { openNote } from '@renderer/lib/mentions'
import { resolveWiki } from '@shared/vault'
import { useBlockFold } from '../../ui/blockFold'
import RunHead from '../../ui/RunHead.vue'
import { useBlockRun } from '../../ui/useBlockRun'
import { useFenceSource } from '../../ui/useFenceSource'
import { valueBlockSettings } from '../../ui/blockSettings'
import { batchToggle } from '../../ui/batchToggle'
import { VALUES_RUN_MODES, valuesOf, withValues, type ValuesRunMode } from './model'

const props = defineProps<{ src: string; path: string; line: number; onChange?: (src: string) => void }>()
const fold = useBlockFold()
const fence = useFenceSource(props)
/** Its settings behind the gear (what it hides from the AI). */
const settings = valueBlockSettings(fence, () => props.path)
const { body, info } = fence
const { run, start, stop, report } = useBlockRun(props, 'values', fence)
const batch = batchToggle(fence)
const s = computed(() => valuesOf(body.value))
const rename = (name: string | undefined) => fence.patchInfo({ name })
async function go(): Promise<void> {
  fence.flush()
  await start()
}

/** The notes to pick from (by path, without .md; this one left out). */
const notes = computed(() => files.value.filter((f) => f !== props.path && /\.md$/i.test(f)).map((f) => f.replace(/\.md$/i, '')))
/** The note it takes (none — not chosen, or not found). */
const source = computed(() => (s.value.from ? resolveWiki(s.value.from, files.value) : undefined))
const MODE: Record<ValuesRunMode, { label: string; hint: string }> = {
  all: { label: 'выполнить', hint: 'Выполнить заметку целиком («Выполнить всё»), потом взять её значения. Её текст не меняется — только результаты' },
  last: { label: 'последние', hint: 'Взять последние результаты заметки, не выполняя её' },
}
const names = computed(() => (run.value?.hasValue && run.value.value ? Object.keys(run.value.value as object) : []))
const seg = 'tw:h-22 tw:py-0 tw:px-7 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[11px] tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg'
</script>

<template>
  <div class="tw:contain-[inline-size] tw:min-w-0 tw:flex tw:flex-col tw:gap-6 tw:py-8 tw:px-10 tw:border tw:border-border tw:[&&]:border-l-3 tw:[&&]:border-l-(--block-ref) tw:rounded-[8px] tw:bg-panel">
    <RunHead :settings="settings" :fold="fold" :batch="batch" :report="report" icon="link" kind="Значения заметки" :name="info.name" :run="run" name-placeholder="значения" @rename="rename" @run="go" @stop="stop" />
    <template v-if="!fold || fold.open">
      <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
        <label class="tw:inline-flex tw:flex-1 tw:min-w-0 tw:items-center tw:gap-4 tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap" title="Заметка, значения которой взять (ссылка [[…]] или путь)">
          [[<SuggestInput class="tw:flex-1 tw:min-w-0 tw:h-22 tw:py-0 tw:px-6" :model-value="s.from" :options="notes" placeholder="заметка" @update:model-value="(v: string) => (body = withValues(body, 'from', v))" />]]
        </label>
        <button class="tw:inline-flex tw:flex-none tw:p-3 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:disabled:opacity-40" :disabled="!source" :title="source ? `Открыть ${source}` : 'Заметка не найдена'" @mousedown.prevent @click="source && openNote(source)"><Icon name="external" :size="12" /></button>
        <span class="tw:inline-flex tw:flex-none tw:border tw:border-border-2 tw:rounded-[6px] tw:overflow-hidden">
          <button class="nb-still" v-for="m in VALUES_RUN_MODES" :key="m" :class="[seg, { on: s.run === m }]" :title="MODE[m].hint" @mousedown.prevent @click="body = withValues(body, 'run', m)">{{ MODE[m].label }}</button>
        </span>
      </div>
      <p v-if="run?.state === 'error'" class="tw:m-0 tw:min-w-0 tw:truncate tw:text-down-fg tw:text-[11.5px]" :title="run.error">{{ run.error }}</p>
      <p v-else-if="names.length" class="tw:m-0 tw:min-w-0 tw:truncate tw:text-muted tw:text-[11.5px] tw:font-data" :title="names.map((n) => `${info.name ?? '…'}.${n}`).join('\n')">→ {{ names.map((n) => `${info.name ?? '…'}.${n}`).join(', ') }}</p>
      <p v-else-if="!run" class="tw:m-0 tw:text-muted tw:text-[11.5px]">Значения связанной заметки под именем блока: {{ '{' }}{{ '{' }} {{ info.name ?? 'имя' }}.значение {{ '}' }}{{ '}' }}</p>
    </template>
  </div>
</template>
