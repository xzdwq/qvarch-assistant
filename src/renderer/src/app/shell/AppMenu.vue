<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import type { MenuItem } from '../../components/MenuButton.vue'
import Popover from '../../components/Popover.vue'
import { lazyView } from '../../lib/lazyView'
import { askAppDialog, type AppDialog } from '../../lib/screenAsk'
import { openPlace, view } from '../../lib/views'
import { sectionOf } from '../sectionModules'
import AppInfoDialog from './AppInfoDialog.vue'
import { runs } from './actionRuns'
import { MENU } from './actions'
import { useAppReload } from './useAppReload'

/** The header's one menu: the settings, then the app's own actions (actions.ts) — the same ones the search does. */
const open = ref(false)
const btn = ref<HTMLElement>()
/** The guide's texts load the first time it is opened. */
const AppGuide = lazyView(() => import('./AppGuide.vue'))
const dialog = ref<AppDialog>()
askAppDialog.taken((d) => (dialog.value = d))
const { reloading } = useAppReload()
/** The settings are a section without a button on the bar: their item is marked while they are shown. */
const inSettings = computed(() => view.value === 'settings')

const settings = sectionOf('settings')
const items = computed<Array<MenuItem & { note?: string }>>(() => [
  { label: settings.label, icon: settings.icon, on: inSettings.value, run: () => openPlace(settings.id) },
  ...Object.entries(MENU).map(([name, a]) => ({ label: a.title, icon: a.icon, title: a.about, note: a.note, separated: a.separated, run: () => runs[name]({}, 'person') })),
])
function pick(it: MenuItem): void {
  open.value = false
  it.run()
}
</script>

<template>
  <div class="tw:relative">
    <button ref="btn" class="tw:cursor-default tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: open || inSettings }" title="Меню: настройки, обновление, инструкция" aria-label="Меню" @click="open = !open"><Icon :name="reloading ? 'refresh' : 'menu'" :size="16" :class="reloading && 'tw:animate-[Shared-spin_0.6s_linear_infinite]'" /></button>
    <Popover v-model:open="open" :anchor="btn" :width="280" :chrome="0" transition="pop" class="dropdown tb-menu tw:p-4 tw:overflow-y-auto tw:bg-pop tw:border tw:border-border-2 tw:rounded-r3 tw:shadow-pop tw:flex tw:flex-col">
      <template v-for="it in items" :key="it.label">
        <div v-if="it.separated" class="sep tw:flex-none tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
        <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: it.on }" :title="it.title" @click="pick(it)"><Icon v-if="it.icon" :name="it.icon" :size="14" />{{ it.label }}<span v-if="it.note" class="muted">{{ it.note }}</span></button>
      </template>
    </Popover>
    <AppGuide v-if="dialog === 'guide'" :section="view" @close="dialog = undefined" />
    <AppInfoDialog v-if="dialog === 'info'" @close="dialog = undefined" />
  </div>
</template>
