<script setup lang="ts">
import { computed } from 'vue'
import type { TabGroup } from '@shared/browser'
import Icon from '../../components/Icon.vue'
import { OWN_MENU } from '../../lib/ownMenu'
import { useBrowserView } from './browserViewContext'
import { groupLabel } from './useTabStrip'

/**
 * A group's head on the strip. Folded — one item for all its tabs (the icon and title of the one shown last, how
 * many there are, their sound); open — a short label in its colour before its tabs. A click opens / folds it; the
 * right button — its editor (name, colour, undo, close). In a column — a line of its own: an arrow, its name, how many
 * tabs it has (a narrow column — their number alone).
 */
const props = defineProps<{ pi: number; group: TabGroup; open: boolean; span: number }>()
const view = useBrowserView()
const { byId } = view.tabs
const { groupDrop } = view.paneDrag
const { clickGroup, groupAudible, openGroupEditor } = view.strip
const { inColumn, icons } = view.tabsPlace
/** Its look where it stands: a label or one item in the row, a line in the column. */
const look = computed(() => {
  if (icons.value) return 'tw:flex-[1_1_100%] tw:justify-center tw:h-24 tw:rounded-r2 tw:hover:bg-wash/7'
  if (inColumn.value) return 'tw:flex-[1_1_100%] tw:min-w-0 tw:gap-6 tw:h-28 tw:px-6 tw:rounded-r2 tw:text-text-2 tw:text-[12px] tw:font-semibold tw:hover:bg-wash/7 tw:hover:text-text'
  return props.open
    ? 'tw:flex-none tw:self-center tw:h-22 tw:px-8 tw:mx-2 tw:rounded-r2 tw:bg-(--tg) tw:text-bg tw:text-[11.5px] tw:font-semibold tw:max-w-140'
    : 'tw:flex-[0_1_200px] tw:w-200 tw:min-w-90 tw:gap-7 tw:h-30 tw:pr-6 tw:pl-8 tw:rounded-[6px_6px_0_0] tw:text-muted tw:text-[12px] tw:shadow-[inset_3px_0_0_var(--tg),inset_0_-2px_0_var(--tg)] tw:hover:bg-wash/4 tw:hover:text-text'
})
const last = computed(() => byId(props.group.last ?? props.group.tabs[0]))
const label = computed(() => groupLabel(props.group))
</script>

<template>
  <div
    class="sitem tw:flex tw:items-center tw:cursor-pointer tw:select-none tw:[&.drop]:outline-2 tw:[&.drop]:outline-accent tw:[&.drop]:-outline-offset-2"
    :class="[look, { drop: groupDrop?.group === group.id }]"
    :style="{ '--tg': `var(--tab-group-${group.color})` }"
    :data-group="group.id"
    v-bind="{ [OWN_MENU]: '' }"
    :data-span="span"
    :data-folded="open ? undefined : ''"
    :title="open ? `Группа «${label}» — свернуть · правая кнопка — изменить` : `Группа «${label}»: ${group.tabs.length} вкл. — развернуть · правая кнопка — изменить`"
    @click="clickGroup(pi, group)"
    @contextmenu.prevent="openGroupEditor($event, pi, group)"
  >
    <template v-if="inColumn">
      <Icon v-if="!icons" :name="open ? 'chevronDown' : 'chevronRight'" :size="12" class="tw:[&&]:flex-none tw:text-(--tg)" />
      <span v-if="!icons" class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ group.name || 'Группа' }}</span>
      <Icon v-if="!open && !icons && groupAudible(group)" name="volume" :size="12" class="tw:[&&]:flex-none" />
      <span class="tw:flex-none tw:min-w-18 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-(--tg) tw:text-bg tw:text-[10.5px] tw:font-semibold tw:leading-16 tw:text-center" :class="{ 'tw:opacity-60': icons && !open }">{{ group.tabs.length }}</span>
    </template>
    <span v-else-if="open" class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ label }}</span>
    <template v-else>
      <img v-if="last?.favicon" class="tw:flex-none tw:w-14 tw:h-14" :src="last.favicon" alt="" />
      <Icon v-else name="layers" :size="12" class="tw:[&&]:flex-none tw:text-(--tg)" />
      <span class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ group.name || last?.title || 'Группа' }}</span>
      <Icon v-if="groupAudible(group)" name="volume" :size="12" class="tw:[&&]:flex-none" />
      <span class="tw:flex-none tw:min-w-16 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-(--tg) tw:text-bg tw:text-[10.5px] tw:font-semibold tw:leading-16 tw:text-center">{{ group.tabs.length }}</span>
    </template>
  </div>
</template>
