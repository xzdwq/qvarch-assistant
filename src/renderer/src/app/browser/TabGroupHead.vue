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
 * right button — its editor (name, colour, undo, close).
 */
const props = defineProps<{ pi: number; group: TabGroup; open: boolean }>()
const view = useBrowserView()
const { byId } = view.tabs
const { groupDrop } = view.paneDrag
const { clickGroup, groupAudible, openGroupEditor } = view.strip
const last = computed(() => byId(props.group.last ?? props.group.tabs[0]))
const label = computed(() => groupLabel(props.group))
</script>

<template>
  <div
    class="sitem tw:flex tw:items-center tw:cursor-pointer tw:select-none tw:[&.drop]:outline-2 tw:[&.drop]:outline-accent tw:[&.drop]:-outline-offset-2"
    :class="[open ? 'tw:flex-none tw:self-center tw:h-22 tw:px-8 tw:mx-2 tw:rounded-r2 tw:bg-(--tg) tw:text-bg tw:text-[11.5px] tw:font-semibold tw:max-w-140' : 'tw:flex-[0_1_200px] tw:w-200 tw:min-w-90 tw:gap-7 tw:h-30 tw:pr-6 tw:pl-8 tw:rounded-[6px_6px_0_0] tw:text-muted tw:text-[12px] tw:shadow-[inset_3px_0_0_var(--tg),inset_0_-2px_0_var(--tg)] tw:hover:bg-white/4 tw:hover:text-text', { drop: groupDrop?.group === group.id }]"
    :style="{ '--tg': `var(--tab-group-${group.color})` }"
    :data-group="group.id"
    v-bind="{ [OWN_MENU]: '' }"
    :data-span="open ? 0 : group.tabs.length"
    :title="open ? `Группа «${label}» — свернуть · правая кнопка — изменить` : `Группа «${label}»: ${group.tabs.length} вкл. — развернуть · правая кнопка — изменить`"
    @click="clickGroup(pi, group)"
    @contextmenu.prevent="openGroupEditor($event, pi, group)"
  >
    <span v-if="open" class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ label }}</span>
    <template v-else>
      <img v-if="last?.favicon" class="tw:flex-none tw:w-14 tw:h-14" :src="last.favicon" alt="" />
      <Icon v-else name="layers" :size="12" class="tw:[&&]:flex-none tw:text-(--tg)" />
      <span class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ group.name || last?.title || 'Группа' }}</span>
      <Icon v-if="groupAudible(group)" name="volume" :size="12" class="tw:[&&]:flex-none" />
      <span class="tw:flex-none tw:min-w-16 tw:h-16 tw:px-4 tw:rounded-[8px] tw:bg-(--tg) tw:text-bg tw:text-[10.5px] tw:font-semibold tw:leading-16 tw:text-center">{{ group.tabs.length }}</span>
    </template>
  </div>
</template>
