<script setup lang="ts">
/**
 * «Очистить документ» in a pane's tab row: after a warning, the pane's note emptied — its text (an edit of one's own:
 * Ctrl+Z brings it back) and its metadata (runs, the AI's memory and journal, agents' lines: gone for good). Its
 * name, colour, emoji and links stay. Not while «Выполнить всё» goes (its results would come back).
 */
import { computed } from 'vue'
import { remoteError } from '@shared/remoteError'
import Icon from '@renderer/components/Icon.vue'
import { noteRun } from '@nb/engine'
import { setText } from '@nb/workspace/noteDocs'
import { sharedDocOfPath } from '@nb/workspace/sharedDocs'
import type { Pane } from '@nb/workspace/paneLayout'
import { noteName } from '@nb/domain/notePaths'
import { useNotebookScreen } from './notebookScreen'
import { clearNoteMeta, noteMetaWhat } from './docai/clearNoteMeta'

const props = defineProps<{ p: Pane; path: string }>()
const { editors, toast } = useNotebookScreen()
const running = computed(() => !!noteRun(props.path).all && !noteRun(props.path).all!.error)

async function clearDoc(): Promise<void> {
  const shared = !!sharedDocOfPath(props.path)
  const whose = shared ? '\n\nЗаметка общая: текст очистится у всех участников.' : ''
  if (!confirm(`Очистить документ «${noteName(props.path)}»?\n\nУдалится весь текст и метаданные: ${noteMetaWhat(shared)}. Название, цвет, эмодзи и связи останутся.${whose}\n\nТекст можно вернуть Ctrl+Z, метаданные — нет.`)) return
  try {
    // the metadata first: failed — the text is left as it was
    await clearNoteMeta(props.path)
    const ed = editors.of(props.p)
    if (ed) ed.clearText()
    else setText(props.path, '')
    toast.say(`Документ «${noteName(props.path)}» очищен`)
  } catch (e) {
    toast.say(remoteError(e))
  }
}
</script>

<template>
  <button
    class="tb tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-white/7 tw:hover:enabled:text-down-fg tw:disabled:opacity-35"
    :disabled="running"
    :title="running ? 'Очистить документ — после окончания «Выполнить всё»' : 'Очистить документ: весь текст и метаданные (результаты блоков, снимки, память ИИ)'"
    @click="clearDoc"
  >
    <Icon name="eraser" :size="14" />
  </button>
</template>
