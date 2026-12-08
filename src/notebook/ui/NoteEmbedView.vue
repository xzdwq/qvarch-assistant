<script setup lang="ts">
/**
 * Another note (or its section) drawn inside this one (`![[Заметка#Раздел]]`, shared/notebook/noteEmbed): read-only
 * and live — the note's document as it is now, typed into elsewhere or changed on disk. A component like the others:
 * its head folds it; Ctrl+click on the head (or the pencil) opens the note itself where the shown part starts.
 */
import { computed } from 'vue'
import { resolveWiki } from '@shared/vault'
import { embedText, type NoteEmbed } from '@shared/notebook/noteEmbed'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import { files } from '@renderer/lib/notebook'
import { useFold } from '@renderer/lib/foldState'
import { doc } from '../workspace/noteDocs'
import FoldHead from './FoldHead.vue'

const props = defineProps<{ embed: NoteEmbed; notePath: string }>()
const path = computed(() => resolveWiki(props.embed.note, files.value))
const source = computed(() => (path.value ? doc(path.value) : undefined))
/** What is shown: none — the note or the place is not there (yet: an unread note says so). */
const text = computed(() => (source.value?.loaded ? embedText(source.value.text, props.embed.place) : undefined))
const self = computed(() => path.value === props.notePath && !props.embed.place)
const name = computed(() => props.embed.note.split('/').pop() ?? props.embed.note)
const open = useFold(() => `embed:${props.notePath}:${props.embed.note}#${props.embed.place ?? ''}`, true)
const fold = { get open() { return open.value }, set: (on: boolean) => void (open.value = on) }

function edit(): void {
  if (path.value) void import('../workspace/noteGoto').then(({ openNoteAt }) => openNoteAt(path.value!, props.embed.place))
}
/** Ctrl+click anywhere on the head — to the source (not a fold). */
function headClick(e: MouseEvent): void {
  if (!(e.ctrlKey || e.metaKey)) return
  e.preventDefault()
  e.stopPropagation()
  edit()
}
</script>

<template>
  <span class="tw:flex tw:flex-col tw:w-full tw:min-w-0 tw:my-4 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel tw:[contain:inline-size]" @mousedown.stop>
    <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-30 tw:px-8 tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:select-none" title="Ctrl+клик — открыть источник на этом месте" @click.capture="headClick">
      <FoldHead icon="note" kind="Вставка" :fold="fold" />
      <span class="tw:min-w-0 tw:truncate tw:text-text-2">{{ name }}<template v-if="embed.place"> › {{ embed.place }}</template></span>
      <span class="tw:flex-1"></span>
      <button v-if="path" type="button" class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Открыть источник на этом месте" @click="edit">
        <Icon name="pencil" :size="12" />
      </button>
    </span>
    <span v-if="open" class="tw:block tw:min-w-0 tw:max-h-480 tw:overflow-auto tw:px-12 tw:pt-2 tw:pb-8 tw:border-t tw:border-border">
      <span v-if="!path" class="tw:text-muted tw:text-[12.5px]">Заметки «{{ embed.note }}» нет</span>
      <span v-else-if="source?.error" class="tw:text-down-fg tw:text-[12.5px]">{{ source.error }}</span>
      <span v-else-if="!source?.loaded" class="tw:text-muted tw:text-[12.5px]">Загрузка…</span>
      <span v-else-if="self" class="tw:text-muted tw:text-[12.5px]">Заметка вставлена сама в себя</span>
      <span v-else-if="text === undefined" class="tw:text-muted tw:text-[12.5px]">В заметке нет «{{ embed.place }}»</span>
      <span v-else-if="!text" class="tw:text-muted tw:text-[12.5px]">Пусто</span>
      <Markdown v-else :text="text" compact />
    </span>
  </span>
</template>
