<script setup lang="ts">
/** A row of what is found: what it is, its variants picked right in it, where it is; whether something goes on from it. */
import type { SearchRow } from '@shared/search/rows'
import Icon from '../../components/Icon.vue'
import { whereOf } from './things/thingViews'
import VariantStrip from './VariantStrip.vue'

const props = defineProps<{ row: SearchRow; selected: boolean; variant: number; open: boolean; inside?: string }>()
const emit = defineEmits<{ point: []; pick: [variant?: number]; inside: [] }>()
const place = () => props.row.place || (props.row.pick.do === 'thing' ? whereOf(props.row.pick.hit) : '')
/** A row of signs only (the emoji): nothing but its variants. */
const bare = () => !props.row.title && !!props.row.choices
</script>

<template>
  <div
    role="option"
    :aria-selected="selected"
    :aria-expanded="row.folder ? open : undefined"
    class="tw:flex tw:items-center tw:gap-8 tw:w-full tw:h-28 tw:box-border tw:px-10 tw:cursor-pointer tw:rounded-r2 tw:text-[12.5px] tw:text-text tw:whitespace-nowrap tw:aria-selected:bg-accent-soft"
    :style="row.depth ? { paddingLeft: `${10 + row.depth * 16}px` } : undefined"
    :title="[row.title, row.hint].filter(Boolean).join('\n')"
    @pointermove="emit('point')"
    @click="emit('pick')"
  >
    <Icon v-if="!bare()" :name="row.folder && open ? 'folderOpen' : row.icon" :size="14" class="tw:flex-none tw:text-muted" />
    <span v-if="row.title" class="tw:truncate" :class="row.hint || row.choices ? 'tw:flex-none tw:max-w-[60%]' : 'tw:flex-1 tw:min-w-0'">{{ row.title }}</span>
    <VariantStrip v-if="row.choices" :choices="row.choices" :at="selected ? variant : undefined" :bare="bare()" @pick="emit('pick', $event)" />
    <span v-else-if="row.hint" class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-[11.5px] tw:text-muted">{{ row.hint }}</span>
    <span v-if="place()" class="tw:flex-none tw:max-w-[30%] tw:truncate tw:text-[11px] tw:text-dim">{{ place() }}</span>
    <!-- something goes on from it: said on every such row, in words — on the one picked (one with variants — under the list: → goes along them) -->
    <template v-if="inside && !row.choices">
      <button v-if="selected" type="button" tabindex="-1" class="tw:flex-none tw:h-18 tw:py-0 tw:px-6 tw:cursor-pointer tw:border tw:border-border-2 tw:rounded-[4px] tw:bg-panel tw:text-[10.5px] tw:text-muted tw:hover:enabled:border-accent tw:hover:enabled:text-text" title="→ или Tab; назад — ←" @click.stop="emit('inside')">{{ inside }} →</button>
      <Icon v-else name="chevronRight" :size="12" class="tw:flex-none tw:text-dim" />
    </template>
  </div>
</template>
