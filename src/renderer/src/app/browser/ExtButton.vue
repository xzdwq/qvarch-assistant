<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ExtControl } from '@shared/extensions/controls'
import { CONTROL_PLACES, CONTROL_PLACE_LABELS } from '@shared/extensions/model'
import ContextMenu from '../../components/ContextMenu.vue'
import Icon, { hasIcon } from '../../components/Icon.vue'
import type { MenuItem } from '../../components/MenuButton.vue'
import { wheelValue } from '@shared/extensions/controls'
import { changeControl, clickControl, extensions, placeControl } from '../../lib/extensions'

/**
 * An extension's button (on the bookmarks bar or on a tab): its icon and / or its text, pressed when the extension
 * says so; a click goes to whoever put it; its right click — where it stands (the bar, the tab, hidden). A button
 * with a value (a volume…) shows its level and turns it by the wheel over it.
 */
const props = defineProps<{ control: ExtControl; tabId?: string; small?: boolean }>()
const menu = ref<{ x: number; y: number }>()
const extName = computed(() => extensions.value.find((x) => x.id === props.control.extId)?.name ?? '')
const valued = computed(() => props.control.value !== undefined)
const tip = computed(() =>
  [props.control.title || props.control.text, valued.value && `${props.control.value}% · колесо мыши — больше / меньше`, extName.value && `Расширение «${extName.value}» · правый клик — где показывать`].filter(Boolean).join('\n'),
)
function onWheel(e: WheelEvent): void {
  if (props.control.value === undefined || !e.deltaY) return
  e.preventDefault()
  const next = wheelValue(props.control.value, props.control.step, e.deltaY)
  if (next !== props.control.value) changeControl(props.control, next, props.tabId)
}
const items = computed<MenuItem[]>(() =>
  CONTROL_PLACES.map((p) => ({ label: CONTROL_PLACE_LABELS[p], icon: p === props.control.place ? 'check' : undefined, disabled: p === props.control.place, run: () => placeControl(props.control, p) })),
)
function onMenu(e: MouseEvent): void {
  menu.value = { x: e.clientX, y: e.clientY }
}
</script>

<template>
  <button
    class="extb tw:relative tw:inline-flex tw:flex-none tw:items-center tw:gap-4 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:whitespace-nowrap tw:hover:bg-wash/10 tw:hover:text-text tw:[&.on]:text-accent-fg tw:[&.on]:bg-accent/18"
    :class="[small ? 'tw:h-18 tw:min-w-18 tw:justify-center tw:text-[11px]' : 'tw:h-24 tw:min-w-24 tw:justify-center tw:text-[12px] tw:[&.txt]:px-6', { on: control.active, txt: !!control.text }]"
    :title="tip"
    @click.stop="clickControl(control, tabId)"
    @pointerdown.stop
    @contextmenu.stop.prevent="onMenu"
    @wheel="onWheel"
  >
    <Icon v-if="control.icon && hasIcon(control.icon)" :name="control.icon" :size="small ? 11 : 13" />
    <!-- its value's level, under it -->
    <span v-if="valued" class="tw:absolute tw:left-3 tw:right-3 tw:bottom-1 tw:h-2 tw:rounded-full tw:bg-text/15 tw:overflow-hidden tw:pointer-events-none"><span class="tw:block tw:h-full tw:bg-(--accent-edge)" :style="{ width: `${control.value}%` }"></span></span>
    <span v-if="control.text && !small" class="tw:max-w-200 tw:overflow-hidden tw:text-ellipsis">{{ control.text }}</span>
    <span v-else-if="control.text && !(control.icon && hasIcon(control.icon))" class="tw:max-w-60 tw:overflow-hidden tw:text-ellipsis">{{ control.text }}</span>
  </button>
  <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" :items="items" @close="menu = undefined" />
</template>
