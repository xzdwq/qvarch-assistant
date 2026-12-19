<script setup lang="ts">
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
 * placed on it stand before its sound (not on a pinned one: no room).
 */
const props = defineProps<{ id: string; pi: number; active: boolean; pinned?: boolean; group?: TabGroup }>()
const view = useBrowserView()
const { byId, closeTab } = view.tabs
const { tabDrag, groupDrop, onTabDown, onTabClick } = view.paneDrag
const { openTabMenu, toggleMute } = view.strip
const t = computed(() => byId(props.id))
const tip = computed(() => {
  const head = props.pinned ? `${t.value?.title || 'Новая вкладка'}\n` : ''
  const sleep = t.value?.asleep ? '\nВкладка спит (память освобождена) — откроется при показе' : ''
  return `${head}${t.value?.url ?? ''}${sleep}`
})
/** The extensions' buttons of this tab. */
const exts = computed(() => (props.pinned ? [] : tabControls(extControls.value, extensions.value, props.id, t.value?.url ?? '')))
/** The middle button: closed (not a pinned one). */
function onMiddle(): void {
  if (!props.pinned) closeTab(props.id)
}
</script>

<template>
  <div
    class="tab sitem tw:group/tab tw:flex tw:items-center tw:gap-7 tw:h-30 tw:pt-0 tw:pr-6 tw:pb-0 tw:pl-10 tw:rounded-[6px_6px_0_0] tw:text-muted tw:text-[12px] tw:cursor-pointer tw:select-none tw:touch-none tw:hover:not-[&.on]:not-[&.dragging]:bg-white/4 tw:hover:not-[&.on]:text-text tw:[&.on]:not-[&.dragging]:bg-panel tw:[&.on]:text-text-hi tw:[&.dragging]:bg-accent/16 tw:[&.grouped]:shadow-[inset_0_-2px_0_var(--tg)] tw:[&.drop]:outline-2 tw:[&.drop]:outline-accent tw:[&.drop]:-outline-offset-2"
    :class="[pinned ? 'pinned tw:relative tw:flex-none tw:w-36 tw:justify-center tw:px-0' : 'tw:flex-[0_1_200px] tw:w-200 tw:min-w-90', { on: active, dragging: tabDrag?.id === id, asleep: t?.asleep, grouped: !!group, drop: groupDrop?.tab === id }]"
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
    <img v-else-if="t?.favicon" class="fav tw:flex-none tw:w-14 tw:h-14 tw:group-[.asleep]/tab:opacity-[0.55]" :src="t.favicon" alt="" />
    <Icon v-else name="globe" :size="12" class="fav0 tw:[&&]:flex-none tw:text-muted tw:group-[.asleep]/tab:opacity-[0.55]" />
    <span v-if="!pinned" class="tname tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:group-[.asleep]/tab:opacity-[0.55]">{{ t?.title || 'Новая вкладка' }}</span>
    <ExtButton v-for="c in exts" :key="`${c.extId}|${c.id}`" :control="c" :tab-id="id" small />
    <button v-if="t?.audible || t?.muted" class="snd tw:flex-none tw:inline-flex tw:p-2 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:hover:bg-white/10 tw:hover:text-text tw:group-[.pinned]/tab:absolute tw:group-[.pinned]/tab:top-0 tw:group-[.pinned]/tab:right-0 tw:group-[.pinned]/tab:p-1" :title="t.muted ? 'Звук выключен — включить' : 'Играет звук — выключить'" @click.stop="toggleMute(id)"><Icon :name="t.muted ? 'volumeOff' : 'volume'" :size="pinned ? 10 : 12" /></button>
    <button v-if="!pinned" class="tx tw:flex-none tw:inline-flex tw:p-2 tw:border-0 tw:rounded-r2 tw:[background:none] tw:text-muted tw:opacity-0 tw:group-hover/tab:not-group-[.on]/tab:opacity-100 tw:group-[.on]/tab:opacity-100 tw:hover:bg-white/10 tw:hover:text-down-fg tw:hover:enabled:border-border-3" title="Закрыть (Ctrl+W, средняя кнопка)" @click.stop="closeTab(id)"><Icon name="x" :size="11" /></button>
  </div>
</template>
