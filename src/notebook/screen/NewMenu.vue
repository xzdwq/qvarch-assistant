<script setup lang="ts">
/**
 * «Создать»: one button for what can be made in the tree — a note (Ctrl+N), a board, a section (folder) — into the
 * place chosen in the tree (a folder, beside a file, the root), named at the menu's top.
 */
import { computed, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { useNotebookScreen } from './notebookScreen'

const { actions, editing, safeNew } = useNotebookScreen()
const { newNote, newBoard, newFolder } = actions
const btn = ref<HTMLElement>()
const open = ref(false)
/** Where new things go, in words. */
const where = computed(() => (editing.targetDir.value ? `в «${editing.targetDir.value}»` : 'в корень'))
/** What can be made: its words, its icon, how. */
const ITEMS = [
  { title: 'Заметка', hint: 'Ctrl+N', icon: 'filePlus', make: () => newNote() },
  { title: 'Доска', hint: 'полотно для схем', icon: 'presentation', make: () => newBoard() },
  { title: 'Раздел', hint: 'папка', icon: 'folderPlus', make: () => newFolder() },
  { title: 'Документ под ПИН', hint: 'в Сейф', icon: 'lock', make: () => (safeNew.value = true) },
] as const
function make(item: (typeof ITEMS)[number]): void {
  open.value = false
  void item.make()
}
</script>

<template>
  <span ref="btn" class="tw:inline-flex">
    <button class="tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:not-[&.on]:bg-wash/7 tw:hover:not-[&.on]:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg" :class="{ on: open }" :title="`Создать ${where}: заметку, доску, раздел; документ под ПИН — в Сейф`" @click="open = !open"><Icon name="plus" :size="16" /></button>
  </span>
  <Popover v-model:open="open" :anchor="btn" :width="240" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-1 tw:p-5 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <div class="tw:flex tw:items-center tw:gap-6 tw:h-22 tw:px-8 tw:text-muted tw:text-[11px] tw:whitespace-nowrap" :title="where"><Icon name="folder" :size="11" class="tw:flex-none" /><span class="tw:min-w-0 tw:truncate">Создать {{ where }}</span></div>
    <button v-for="i in ITEMS" :key="i.title" class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-text tw:whitespace-nowrap tw:hover:bg-hover" @click="make(i)">
      <Icon :name="i.icon" :size="14" /><span>{{ i.title }}</span><span class="tw:flex-1"></span><span class="tw:text-muted tw:text-[11px]">{{ i.hint }}</span>
    </button>
  </Popover>
</template>
