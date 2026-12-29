<script setup lang="ts">
import { COLUMN_TAB, DOC_TAB } from '@renderer/lib/tabLook'
import { computed } from 'vue'
import type { TabGroup } from '@shared/browser'
import { tabControls } from '@shared/extensions/controls'
import Icon from '../../components/Icon.vue'
import { extControls, extensions } from '../../lib/extensions'
import ExtButton from './ExtButton.vue'
import { OWN_MENU } from '../../lib/ownMenu'
import { useBrowserView } from './browserViewContext'

/**
 * A tab on the strip: its icon (loading — a spinner), its title, its sound (a click turns it off / on), its cross. A
 * pinned one — its icon alone, no cross; a grouped one — underlined in its group's colour. The extensions' buttons
 * placed on it stand before its sound (not on an icon alone: no room). In a column it takes a line of its own (a narrow
 * column — icons alone).
 */
const props = defineProps<{ id: string; pi: number; active: boolean; pinned?: boolean; group?: TabGroup }>()
const view = useBrowserView()
const { byId, closeTab } = view.tabs
const { tabDrag, groupDrop, onTabDown, onTabClick } = view.paneDrag
const { openTabMenu, toggleMute } = view.strip
const { inColumn, icons } = view.tabsPlace
const t = computed(() => byId(props.id))
/** Its icon alone: pinned, or in a narrow column. */
const iconOnly = computed(() => props.pinned || icons.value)
/** Its look and size where it stands: in the row, in the column. */
const look = computed(() => {
  if (!inColumn.value) return [DOC_TAB, 'tw:gap-7 tw:h-30 tw:pr-6 tw:pl-10 tw:[&.grouped]:shadow-[inset_0_-2px_0_var(--tg)]', props.pinned ? 'pinned tw:relative tw:flex-none tw:w-36 tw:justify-center tw:px-0' : 'tw:flex-[0_1_200px] tw:w-200 tw:min-w-90']
  const line = icons.value ? 'tw:flex-[1_1_100%] tw:justify-center' : 'tw:flex-[1_1_100%] tw:min-w-0 tw:gap-7 tw:pr-6 tw:pl-10 tw:[&.grouped]:ml-8'
  return [COLUMN_TAB, 'tw:h-30 tw:[&.grouped]:shadow-[inset_3px_0_0_var(--tg)]', props.pinned ? 'pinned tw:flex-none tw:w-36 tw:justify-center' : line]
})
const tip = computed(() => {
  const head = iconOnly.value ? `${t.value?.title || 'Новая вкладка'}\n` : ''
  const sleep = t.value?.asleep ? '\nВкладка спит (память освобождена) — откроется при показе' : ''
  return `${head}${t.value?.url ?? ''}${sleep}`
})
/** The extensions' buttons of this tab. */
const exts = computed(() => (iconOnly.value ? [] : tabControls(extControls.value, extensions.value, props.id, t.value?.url ?? '')))
/** The middle button: closed (not a pinned one). */
function onMiddle(): void {
  if (!props.pinned) closeTab(props.id)
}
</script>

<template>
  <div
    class="tab sitem tw:group/tab tw:flex tw:items-center tw:py-0 tw:text-[12px] tw:cursor-pointer tw:select-none tw:touch-none tw:[&.dragging]:bg-accent/16 tw:[&.on.dragging]:bg-accent/16 tw:[&.drop]:outline-2 tw:[&.drop]:outline-accent tw:[&.drop]:-outline-offset-2"
    :class="[look, { icon: iconOnly,  on: active, dragging: tabDrag?.id === id, asleep: t?.asleep, grouped: !!group, drop: groupDrop?.tab === id }]"
    :style="group ? { '--tg': `var(--tab-group-${group.color})` } : undefined"
    :data-id="id"
    data-span="1"
    v-bind="{ [OWN_MENU]: '' }"
    :title="tip"
    @pointerdown="onTabDown($event, pi, id)"
    @click="onTabClick(pi, id)"
    @mousedown.middle.prevent="onMiddle"
    @contextmenu.prevent="openTabMenu($event, pi, id)"
  >
    <span v-if="t?.loading" class="spin tw:flex-none tw:w-12 tw:h-12 tw:border-2 tw:border-border-2 tw:[&&]:border-t-accent tw:rounded-[50%] tw:animate-[Shared-spin_0.8s_linear_infinite]"></span>
    <img v-else-if="t?.favicon" class="fav tw:flex-none tw:w-14 tw:h-14 tw:group-[.asleep]/tab:opacity-(--tab-asleep-opacity)" :src="t.favicon" alt="" />
    <Icon v-else name="globe" :size="12" class="fav0 tw:[&&]:flex-none tw:text-muted tw:group-[.asleep]/tab:opacity-(--tab-asleep-opacity)" />
    <span v-if="!iconOnly" class="tname tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:group-[.asleep]/tab:opacity-(--tab-asleep-opacity)">{{ t?.title || 'Новая вкладка' }}</span>
    <ExtButton v-for="c in exts" :key="`${c.extId}|${c.id}`" :control="c" :tab-id="id" small />
    <button v-if="t?.audible || t?.muted" class="snd tw:flex-none tw:inline-flex tw:p-2 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:hover:bg-wash/10 tw:hover:text-text tw:group-[.icon]/tab:absolute tw:group-[.icon]/tab:top-0 tw:group-[.icon]/tab:right-0 tw:group-[.icon]/tab:p-1" :title="t.muted ? 'Звук выключен — включить' : 'Играет звук — выключить'" @click.stop="toggleMute(id)"><Icon :name="t.muted ? 'volumeOff' : 'volume'" :size="iconOnly ? 10 : 12" /></button>
    <button v-if="!iconOnly" class="tx tw:flex-none tw:inline-flex tw:p-2 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:opacity-0 tw:group-hover/tab:not-group-[.on]/tab:opacity-100 tw:group-[.on]/tab:opacity-100 tw:hover:bg-wash/10 tw:hover:text-down-fg tw:hover:enabled:border-border-3" title="Закрыть (Ctrl+W, средняя кнопка)" @click.stop="closeTab(id)"><Icon name="x" :size="11" /></button>
  </div>
</template>
