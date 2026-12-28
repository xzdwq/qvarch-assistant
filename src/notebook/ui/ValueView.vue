<script setup lang="ts">
/**
 * A value or a result shown (pretty JSON or its text; a huge one cut on screen) with «Скачать» in its corner — the
 * whole value as a file, whatever its size (JSON; a plain text — .txt). `parse` — a text is shown and kept as JSON
 * when it is one (an answer's body). `hide` — the block's hidden fields (shared/notebook/hiddenFields): shown as
 * ••••••, a click on one reveals it, the eye — all of them (in memory only); the file has the real values.
 */
import { computed, ref } from 'vue'
import { prettyValue, valueFile } from '@nb/domain/values'
import { maskForScreen } from '@shared/notebook/hiddenFields'
import { remoteError } from '@shared/remoteError'
import CodeArea from '@renderer/components/CodeArea.vue'
import Icon from '@renderer/components/Icon.vue'
import { hiddenMarks } from './hiddenMarks'

const props = withDefaults(defineProps<{ value: unknown; name?: string; parse?: boolean; minHeight?: number; hide?: readonly string[] }>(), { name: '', parse: false, minHeight: 24, hide: undefined })
const file = computed(() => valueFile(props.value, props.parse))
/** The hidden places revealed by a click (this view's, while it is shown). */
const revealed = ref(new Set<string>())
const masked = computed(() => (props.hide ? maskForScreen(props.value, props.hide, revealed.value) : undefined))
const shown = computed(() => (masked.value ? prettyValue(masked.value.value) : file.value.ext === 'json' && typeof props.value === 'string' ? prettyValue(file.value.text) : prettyValue(props.value)))
const anyRevealed = computed(() => revealed.value.size > 0)
/** The n-th mask clicked: its value shown. */
function reveal(n: number): void {
  const place = masked.value?.hidden[n]
  if (place !== undefined) revealed.value = new Set(revealed.value).add(place)
}
/** The eye: all shown — or all hidden again. */
function toggleAll(): void {
  revealed.value = anyRevealed.value ? new Set() : new Set(masked.value?.hidden ?? [])
}
const marks = hiddenMarks(reveal)
const said = ref('')
async function save(): Promise<void> {
  said.value = ''
  const { text, ext } = file.value
  const base = (props.name || 'значение').replace(/[\\/:*?"<>|]+/g, '_')
  try {
    await window.qa.fileSave(new TextEncoder().encode(text), `${base}.${ext}`, ext)
  } catch (e) {
    said.value = remoteError(e)
  }
}
</script>

<template>
  <div class="tw:group/val tw:relative tw:min-w-0">
    <!-- (its buttons stay in sight while a long value is scrolled) -->
    <div class="tw:sticky tw:top-0 tw:z-2 tw:h-0">
    <span class="tw:absolute tw:top-4 tw:right-4 tw:inline-flex tw:gap-2">
      <button
        v-if="masked && (masked.hidden.length || anyRevealed)"
        class="tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border tw:border-border-2 tw:rounded-[5px] tw:bg-panel tw:text-muted tw:opacity-60 tw:group-hover/val:opacity-100 tw:hover:text-text tw:hover:bg-hover"
        :title="anyRevealed ? 'Скрыть значения снова' : 'Показать скрытые значения (ИИ их не видит)'"
        @mousedown.prevent
        @click="toggleAll"
      >
        <Icon :name="anyRevealed ? 'eyeOff' : 'eye'" :size="12" />
      </button>
      <button
        class="tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border tw:border-border-2 tw:rounded-[5px] tw:bg-panel tw:text-muted tw:opacity-60 tw:group-hover/val:opacity-100 tw:hover:text-text tw:hover:bg-hover"
        :title="`Скачать целиком (${file.ext === 'json' ? 'JSON' : 'текст'})`"
        @mousedown.prevent
        @click="save"
      >
        <Icon name="download" :size="12" />
      </button>
    </span>
    </div>
    <CodeArea :model-value="shown" :lang="file.ext === 'json' || masked ? 'json' : 'text'" readonly :min-height="minHeight" :extensions="marks" />
    <p v-if="said" class="tw:m-0 tw:mt-4 tw:text-down-fg tw:text-[11.5px]">{{ said }}</p>
  </div>
</template>
