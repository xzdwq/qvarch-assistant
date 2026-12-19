<script setup lang="ts">
import { computed } from 'vue'
import { CONTROL_PLACES, CONTROL_PLACE_LABELS, type BrowserExtension, type ControlPlace } from '@shared/extensions/model'
import Icon, { hasIcon } from '../../../components/Icon.vue'
import { extControls } from '../../../lib/extensions'
import { EXT_UI } from './extUi'

/**
 * An extension's buttons and where each stands: the ones its scripts put now, and the ones the person placed before
 * (their page closed — still remembered). «Как в расширении» — the place its script gives.
 */
const props = defineProps<{ ext: BrowserExtension }>()
/** Its buttons by id (a page's one on several tabs — once). */
const rows = computed(() => {
  const out = new Map<string, { id: string; icon: string; text: string; place: ControlPlace; live: boolean }>()
  for (const c of extControls.value) if (c.extId === props.ext.id && !out.has(c.id)) out.set(c.id, { id: c.id, icon: c.icon, text: c.text || c.title, place: c.place, live: true })
  for (const [id, place] of Object.entries(props.ext.places)) if (!out.has(id)) out.set(id, { id, icon: '', text: '', place, live: false })
  return [...out.values()]
})
const place = (id: string, p?: ControlPlace) => void window.qa.extensions('place', props.ext.id, id, p)
/** Each place's icon (its name — the tooltip). */
const PLACE_ICONS: Record<ControlPlace, string> = { bar: 'list', tab: 'browser', hidden: 'eyeOff' }
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-4">
    <div v-for="r in rows" :key="r.id" class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:py-4 tw:px-6 tw:border tw:border-border tw:rounded-[6px]" :class="{ 'tw:opacity-60': !r.live }" :title="r.live ? '' : 'Сейчас не показана: её страница не открыта или фон не запущен'">
      <Icon v-if="r.icon && hasIcon(r.icon)" :name="r.icon" :size="13" class="tw:flex-none" />
      <span class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap"><b class="tw:font-data tw:text-[11.5px]">{{ r.id }}</b> <span class="tw:text-muted">{{ r.text }}</span></span>
      <span class="tw:inline-flex tw:flex-none tw:gap-2">
        <button v-for="p in CONTROL_PLACES" :key="p" class="tw:h-22 tw:[&.on]:bg-accent/18 tw:[&.on]:text-accent-fg" :class="[EXT_UI.icon, { on: r.place === p }]" :title="CONTROL_PLACE_LABELS[p]" @click="place(r.id, p)"><Icon :name="PLACE_ICONS[p]" :size="12" /></button>
        <button v-if="ext.places[r.id]" :class="EXT_UI.icon" class="tw:h-22" title="Как задано в расширении" @click="place(r.id)"><Icon name="undo" :size="11" /></button>
      </span>
    </div>
    <p v-if="!rows.length" :class="EXT_UI.empty">Кнопок нет: их ставят скрипты — qa.ui.set на странице или ext.ui.set в фоне</p>
  </div>
</template>
