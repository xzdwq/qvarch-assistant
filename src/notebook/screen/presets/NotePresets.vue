<script setup lang="ts">
import { ref } from 'vue'
import type { EditorView } from '@codemirror/view'
import Icon from '@renderer/components/Icon.vue'
import type { PopoverPoint } from '@renderer/lib/usePopover'
import { addPreset, addPresetItem, freePresetName, movePresetItem, presetItemTitle, presetTextSign, removePresetItem, updatePresetItem, type PresetItem, type PresetItemDraft } from '@nb/commands/notePresets'
import { noteCommand } from '@nb/commands/registry'
import { insertPreset } from '@nb/editor/presets/presetInsert'
import { newPresetId, presetStore, shownPreset } from '@nb/workspace/notePresets'
import { usePresetDrag, type PresetGrab } from './usePresetDrag'
import PresetSwitcher from './PresetSwitcher.vue'
import PresetAddMenu from './PresetAddMenu.vue'
import PresetItemMenu from './PresetItemMenu.vue'

/**
 * The note templates' panel, a narrow column at the note's left: the templates' switch, «put in the whole template»,
 * its items in order (a component's icon, a text's first letters, an empty line's dash), «+» to add. A click puts in
 * at the cursor; dragged — into a note where dropped, or to another place in the list; right click — edit, remove.
 */
const props = defineProps<{
  /** The pane's note editor (a click puts in there). */
  view?: EditorView
}>()
const list = ref<HTMLElement>()
const menuItem = ref<PresetItem>()
const menuAt = ref<PopoverPoint>()

const put = (items: readonly PresetItem[]) => props.view && void insertPreset(props.view, items, { kind: 'cursor' })
const { press, listGap, dragged } = usePresetDrag({
  list: () => list.value,
  click: (g) => put(g.items),
  reorder(itemId, gap) {
    const p = shownPreset.value
    if (p) presetStore.value = movePresetItem(presetStore.value, p.id, itemId, gap)
  },
  drop: (g, d) => void insertPreset(d.view, g.items, d.target),
})
const grabAll = (): PresetGrab => ({ items: shownPreset.value?.items ?? [], label: `Шаблон «${shownPreset.value?.name ?? ''}»` })
const grabItem = (i: PresetItem): PresetGrab => ({ items: [i], label: presetItemTitle(i), itemId: i.id })

/** An item added to the current template (none yet — the first template made for it). */
function add(draft: PresetItemDraft): void {
  let s = presetStore.value
  if (!shownPreset.value) s = addPreset(s, newPresetId(), freePresetName(s))
  const p = s.presets.find((x) => x.id === s.current) ?? s.presets[0]
  presetStore.value = addPresetItem(s, p.id, { ...draft, id: newPresetId() } as PresetItem)
}
function change(item: PresetItem): void {
  const p = shownPreset.value
  if (p) presetStore.value = updatePresetItem(presetStore.value, p.id, item)
}
function remove(id: string): void {
  const p = shownPreset.value
  if (p) presetStore.value = removePresetItem(presetStore.value, p.id, id)
}
function openMenu(e: MouseEvent, i: PresetItem): void {
  menuAt.value = { x: e.clientX, y: e.clientY, from: e.currentTarget as HTMLElement }
  menuItem.value = i
}
const HINT = 'клик — вставить у курсора, перетащить — в нужное место заметки или выше / ниже в панели, правый клик — изменить'
const BTN = 'tw:relative tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:min-h-22 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:cursor-grab tw:select-none tw:hover:bg-wash/8 tw:hover:text-text tw:[&.moving]:opacity-40'
</script>

<template>
  <div class="tw:flex-none tw:flex tw:flex-col tw:items-center tw:gap-4 tw:w-32 tw:min-h-0 tw:py-6 tw:border-r tw:border-r-border">
    <PresetSwitcher />
    <button
      class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-accent/14 tw:text-accent-fg tw:cursor-grab tw:hover:bg-accent/24 tw:disabled:opacity-40 tw:disabled:cursor-default tw:disabled:bg-transparent"
      :disabled="!shownPreset?.items.length"
      :title="shownPreset?.items.length ? `Вставить весь шаблон «${shownPreset.name}» у курсора · перетащить — в нужное место` : 'Шаблон пуст — добавьте в него строки и компоненты (+)'"
      @mousedown.prevent
      @pointerdown="press($event, grabAll())"
      @click="$event.detail === 0 && put(grabAll().items)"
    >
      <Icon name="layers" :size="14" />
    </button>
    <span class="tw:flex-none tw:w-16 tw:h-1 tw:bg-border"></span>
    <div ref="list" class="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:min-h-0 tw:overflow-y-auto tw:[scrollbar-width:none]">
      <button
        v-for="(i, n) in shownPreset?.items ?? []"
        :key="i.id"
        data-preset-item
        :class="[BTN, { moving: dragged === i.id, gapb: listGap === n, gapa: listGap === n + 1 && n + 1 === shownPreset?.items.length }]"
        class="tw:[&.gapb]:shadow-[0_-2px_0_var(--accent-edge)] tw:[&.gapa]:shadow-[0_2px_0_var(--accent-edge)]"
        :title="`${presetItemTitle(i)} · ${HINT}`"
        @mousedown.prevent
        @pointerdown="press($event, grabItem(i))"
        @click="$event.detail === 0 && put([i])"
        @contextmenu.prevent="openMenu($event, i)"
      >
        <Icon v-if="i.kind === 'component'" :name="noteCommand(i.command).icon" :size="14" />
        <span v-else-if="!i.text" class="tw:w-12 tw:border-t tw:border-dashed tw:border-t-muted"></span>
        <span v-else class="tw:max-w-24 tw:overflow-hidden tw:text-[10px] tw:whitespace-nowrap" :class="i.kind === 'word' ? 'tw:px-2 tw:rounded-r1 tw:border tw:border-accent/40 tw:text-accent-fg tw:leading-[14px]' : 'tw:leading-[18px]'">{{ presetTextSign(i.text, i.kind === 'word' ? 2 : 3) }}</span>
      </button>
    </div>
    <PresetAddMenu @add="add" />
    <PresetItemMenu :item="menuItem" :at="menuAt" @close="menuItem = undefined" @change="change" @remove="remove" @insert="(i) => put([i])" />
  </div>
</template>
