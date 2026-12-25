<script setup lang="ts">
/** The presets by groups: run one (a click), edit / remove it, drag it by the handle (into another group too); a group's menu. */
import { computed, nextTick, ref } from 'vue'
import { presetGroups } from '@shared/terminalPresets'
import Icon, { type IconName } from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import { openWhile } from '../../lib/usePopover'
import { usePresetGroups } from './usePresetGroups'
import { useTermView } from './termViewContext'

const { config, runner, presets } = useTermView()
const { cfg } = config
const { runPreset } = runner
const { addPreset, edit, removePreset, renameGroup, shiftGroup } = presets
const listEl = ref<HTMLElement>()
const { rows, drag, toggle, startDrag } = usePresetGroups(config, listEl)

/** The group whose menu is open, and the button it opened from. */
const menu = ref<{ name: string; at: HTMLElement }>()
const menuOpen = openWhile(menu)
/** The group renamed in place. */
const renaming = ref<{ name: string; text: string }>()
function startRename(name: string): void {
  renaming.value = { name, text: name }
  void nextTick(() => listEl.value?.querySelector<HTMLInputElement>('input.gname')?.select())
}
/** Enter / leaving the field keeps the name (a blank one — as it was), Esc drops it. */
function endRename(keep: boolean): void {
  const r = renaming.value
  renaming.value = undefined
  if (keep && r?.text.trim() && r.text.trim() !== r.name) renameGroup(r.name, r.text)
}
const menuItems = computed<Array<{ label: string; icon: IconName; off?: boolean; run: (name: string) => void }>>(() => {
  const groups = presetGroups(cfg.value.presets)
  const at = groups.indexOf(menu.value?.name ?? '')
  return [
    { label: 'Переименовать', icon: 'pencil', run: startRename },
    { label: 'Выше', icon: 'arrowUp', off: at <= 0, run: (n) => shiftGroup(n, -1) },
    { label: 'Ниже', icon: 'arrowDown', off: at === groups.length - 1, run: (n) => shiftGroup(n, 1) },
    { label: 'Расформировать', icon: 'x', run: (n) => renameGroup(n, '') },
  ]
})
</script>

<template>
        <div class="psh tw:flex tw:items-center tw:h-32 tw:pt-0 tw:pr-6 tw:pb-0 tw:pl-12">
          <span class="cap">Команды</span>
          <span class="grow tw:flex-1"></span>
          <button class="tw:inline-flex tw:p-5 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg" title="Новый пресет" @click="addPreset()"><Icon name="plus" :size="14" /></button>
        </div>
        <div ref="listEl" class="plist tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:pt-0 tw:pr-0 tw:pb-4 tw:pl-0">
          <template v-for="r in rows" :key="r.kind === 'group' ? `g:${r.name}` : r.preset.id">
            <div v-if="r.kind === 'group'" class="tw:group/pg tw:flex tw:items-center tw:gap-6 tw:h-28 tw:pr-4 tw:pl-8 tw:text-text-2 tw:text-[12.5px] tw:cursor-pointer tw:select-none tw:hover:bg-hover" @click="toggle(r.name)">
              <Icon :name="r.folded ? 'chevronRight' : 'chevronDown'" :size="11" class="tw:flex-none tw:text-dim" />
              <input v-if="renaming?.name === r.name" v-model="renaming.text" class="gname tw:flex-1 tw:min-w-0 tw:h-22 tw:text-[12.5px]" spellcheck="false" @click.stop @keydown.enter.prevent="endRename(true)" @keydown.esc.stop.prevent="endRename(false)" @blur="endRename(true)" />
              <template v-else>
                <span class="tw:flex-1 tw:min-w-0 tw:truncate" :title="r.name">{{ r.name }}</span>
                <button class="tw:hidden tw:group-hover/pg:inline-flex tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg" title="Новый пресет в этой группе" @click.stop="addPreset(r.name)"><Icon name="plus" :size="12" /></button>
                <button class="tw:hidden tw:group-hover/pg:inline-flex tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi" title="Группа" @click.stop="menu = menu?.name === r.name ? undefined : { name: r.name, at: $event.currentTarget as HTMLElement }"><Icon name="more" :size="12" /></button>
                <span class="tw:flex-none tw:font-data tw:text-[10.5px] tw:text-dim">{{ r.count }}</span>
              </template>
            </div>
            <div v-else class="pr tw:group/pr tw:flex tw:items-center tw:min-h-30 tw:pt-0 tw:pr-4 tw:pb-0 tw:hover:not-[&.drag]:bg-hover tw:[&.drag]:bg-accent-soft tw:[&.drag]:[outline:1px_solid_var(--accent-edge)]" :class="[r.preset.group ? 'tw:pl-14' : 'tw:pl-2', { drag: drag?.keep === r.preset.id }]">
              <span class="grip tw:inline-flex tw:py-4 tw:px-3 tw:text-dim tw:cursor-grab tw:touch-none" title="Перетащить — в другое место или группу" @pointerdown="startDrag($event, r.preset.id)"><Icon name="grip" :size="12" /></span>
              <button class="prun tw:group/prun tw:flex-1 tw:min-w-0 tw:flex tw:items-center tw:gap-7 tw:self-stretch tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :title="r.preset.cmd" @click="runPreset(r.preset)">
                <Icon :name="r.preset.run ? 'play' : 'pencil'" :size="11" class="pi tw:[&&]:flex-none tw:text-up-fg tw:[&.type]:text-warn-fg" :class="{ type: !r.preset.run }" />
                <span class="pn tw:group-hover/prun:text-accent-fg tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ r.preset.name }}</span>
              </button>
              <span class="pacts tw:hidden tw:group-hover/pr:inline-flex">
                <button class="tw:inline-flex tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi" title="Изменить" @click="edit(r.preset)"><Icon name="pencil" :size="11" /></button>
                <button class="tw:inline-flex tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi" title="Удалить" @click="removePreset(r.preset)"><Icon name="trash" :size="11" /></button>
              </span>
            </div>
          </template>
          <p v-if="!cfg.presets.length" class="none tw:my-10 tw:mx-12 tw:text-muted tw:text-[11.5px]">Пресетов нет — «+» сверху</p>
        </div>
        <Popover v-model:open="menuOpen" :anchor="menu?.at" :width="190" class="tw:fixed tw:z-3000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
          <button v-for="m in menuItems" :key="m.label" class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:enabled:bg-hover tw:disabled:opacity-45" :disabled="m.off" @click="((name) => ((menu = undefined), name && m.run(name)))(menu?.name)">
            <Icon :name="m.icon" :size="12" class="tw:text-muted" />{{ m.label }}
          </button>
        </Popover>
</template>
