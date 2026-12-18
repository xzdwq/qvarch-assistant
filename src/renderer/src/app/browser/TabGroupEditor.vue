<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { TAB_GROUP_COLORS, type TabGroupColor } from '@shared/browser'
import Icon from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import { useBrowserView } from './browserViewContext'

/** A group's editor by its head: its name (typed — kept at once), its colour, the group undone, its tabs closed. */
/** Each colour's name (its swatch's hint). */
const COLOR_NAMES: Record<TabGroupColor, string> = { blue: 'Синий', green: 'Зелёный', yellow: 'Жёлтый', red: 'Красный', purple: 'Фиолетовый', cyan: 'Бирюзовый', orange: 'Оранжевый', grey: 'Серый' }
const { groupEdit, editedGroup, ungroupEdited, closeEditedGroup } = useBrowserView().strip
const group = computed(() => editedGroup())
const open = computed({ get: () => !!group.value, set: (on) => void (on || (groupEdit.value = undefined)) })
const nameEl = ref<HTMLInputElement>()
watch(open, (on) => on && void nextTick(() => nameEl.value?.select()))
function onName(e: Event): void {
  if (group.value) group.value.name = (e.target as HTMLInputElement).value
}
</script>

<template>
  <Popover v-model:open="open" :anchor="groupEdit?.anchor" :width="232" align-left :chrome="0" class="bv-group tw:flex tw:flex-col tw:gap-8 tw:p-8 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
    <template v-if="group">
      <input ref="nameEl" class="tw:h-28 tw:px-8 tw:text-[12.5px]" :value="group.name" placeholder="Название группы" maxlength="80" @input="onName" @keydown.enter.prevent="open = false" />
      <div class="tw:flex tw:items-center tw:gap-6" role="radiogroup" aria-label="Цвет группы">
        <button v-for="c in TAB_GROUP_COLORS" :key="c" class="tw:w-20 tw:h-20 tw:p-0 tw:border-2 tw:border-transparent tw:rounded-[50%] tw:bg-(--c) tw:[&.on]:border-text-hi" :class="{ on: group.color === c }" :style="{ '--c': `var(--tab-group-${c})` }" role="radio" :aria-checked="group.color === c" :title="COLOR_NAMES[c]" @click="group.color = c"></button>
      </div>
      <div class="tw:h-1 tw:bg-border"></div>
      <button class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:bg-hover" @click="ungroupEdited"><Icon name="layers" :size="13" />Разгруппировать</button>
      <button class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:bg-hover tw:hover:text-down-fg" @click="closeEditedGroup"><Icon name="x" :size="13" />Закрыть группу ({{ group.tabs.length }})</button>
    </template>
  </Popover>
</template>
