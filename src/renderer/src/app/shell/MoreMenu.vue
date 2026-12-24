<script setup lang="ts">
import { ref } from 'vue'
import type { AppCommand } from '@shared/api'
import Icon from '../../components/Icon.vue'
import type { MenuItem } from '../../components/MenuButton.vue'
import Popover from '../../components/Popover.vue'
import { lazyView } from '../../lib/lazyView'
import { view } from '../../lib/views'
import AppInfoDialog from './AppInfoDialog.vue'

/** The header's «Ещё» (three dots): the island, the data's folder, the guide and the properties of the app, leaving it. */
const open = ref(false)
const btn = ref<HTMLElement>()
/** The guide's texts load the first time it is opened. */
const AppGuide = lazyView(() => import('./AppGuide.vue'))
const dialog = ref<'guide' | 'info'>()

const command = (cmd: AppCommand) => () => window.qa.command(cmd)
const ITEMS: Array<MenuItem & { note?: string }> = [
  { label: 'Показать / скрыть island', icon: 'layers', run: command('island-toggle') },
  { label: 'Вернуть island наверх по центру', icon: 'move', run: command('island-reset') },
  { label: 'Открыть папку с данными', icon: 'external', separated: true, run: command('open-data-folder') },
  { label: 'Инструменты разработчика', icon: 'code', run: command('devtools') },
  { label: 'Инструкция', icon: 'book', separated: true, run: () => (dialog.value = 'guide') },
  { label: 'Свойства', icon: 'info', run: () => (dialog.value = 'info') },
  { label: 'Выход', note: '(трекинг остановится)', icon: 'x', separated: true, run: command('quit') },
]
function pick(it: MenuItem): void {
  open.value = false
  it.run()
}
</script>

<template>
  <div class="tw:relative">
    <button ref="btn" class="tw:cursor-default tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: open }" title="Ещё" aria-label="Ещё" @click="open = !open"><Icon name="more" :size="16" /></button>
    <Popover v-model:open="open" :anchor="btn" :width="280" :chrome="0" transition="pop" class="dropdown tb-menu tw:p-4 tw:overflow-y-auto tw:bg-pop tw:border tw:border-border-2 tw:rounded-r3 tw:shadow-pop tw:flex tw:flex-col">
      <template v-for="it in ITEMS" :key="it.label">
        <div v-if="it.separated" class="sep tw:flex-none tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
        <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="pick(it)"><Icon v-if="it.icon" :name="it.icon" :size="14" />{{ it.label }}<span v-if="it.note" class="muted">{{ it.note }}</span></button>
      </template>
    </Popover>
    <AppGuide v-if="dialog === 'guide'" :section="view" @close="dialog = undefined" />
    <AppInfoDialog v-if="dialog === 'info'" @close="dialog = undefined" />
  </div>
</template>
