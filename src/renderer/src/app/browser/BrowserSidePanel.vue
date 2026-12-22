<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../../components/Icon.vue'
import { useBrowserView } from './browserViewContext'
import { BROWSER_PANELS } from './panels/browserPanels'
import type { PanelFill, PanelMark } from './panels/panelView'
import { panelViewOf } from './panels/panelViews'

/**
 * The side panel at the right (its width dragged): its tabs and the panel shown — each one a module
 * (`panels/<id>/`: its name, hint, icon; its screen, what it is given, its tab's mark and count).
 */
const view = useBrowserView()
const { recOpen, dragRec, panelMode } = view.side
/** How a panel takes the side: fills it under the tabs (its own scrolling inside), grows in it. */
const FILL_CLASS: Record<PanelFill, string> = { side: 'hpanel tw:flex-1 tw:[&&]:min-h-0', grow: 'tw:flex-1' }
const tabs = computed(() =>
  BROWSER_PANELS.map((p) => {
    const v = panelViewOf(p.id)
    return { ...p, mark: v.mark?.(view), count: v.count?.(view) ?? 0 }
  }),
)
const shown = computed(() => {
  const v = panelViewOf(panelMode.value)
  return { is: v.is, class: v.fill && FILL_CLASS[v.fill], bind: v.bind?.(view) }
})
/** How a tab's icon is marked. */
const MARK_CLASS: Record<PanelMark, string> = {
  live: 'tw:text-accent-fg',
  rec: 'tw:text-down tw:animate-[Shared-blink-25_1s_steps(2)_infinite]',
}
/** A panel's tab (its label hidden when the side is narrow and it is not the one shown). */
const tabBtn = 'tw:group/ptab tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:h-28 tw:py-0 tw:px-10 tw:whitespace-nowrap tw:border-0 tw:rounded-r2 tw:not-[&.on]:bg-transparent tw:not-[&.on]:text-muted tw:text-[12.5px] tw:[&.on]:bg-accent/18 tw:[&.on]:text-text-hi'
</script>

<template>
  <aside v-if="recOpen" class="rec tw:relative tw:flex tw:flex-col tw:min-w-0 tw:min-h-0 tw:border-l tw:border-l-border tw:bg-panel">
    <span class="rgrip tw:absolute tw:top-0 tw:bottom-0 tw:-left-3 tw:z-3 tw:w-6 tw:cursor-col-resize tw:hover:bg-accent-line" @pointerdown="dragRec"></span>
    <div class="pmode tw:flex tw:items-center tw:gap-2 tw:h-36 tw:min-w-0 tw:py-0 tw:px-6 tw:border-b tw:border-b-border tw:overflow-hidden tw:@container">
      <button v-for="t in tabs" :key="t.id" :class="[tabBtn, { on: panelMode === t.id }]" :title="t.title" @click="panelMode = t.id">
        <Icon :name="t.icon" :size="12" :class="t.mark && MARK_CLASS[t.mark]" />
        <span class="pl tw:@max-[600px]:group-[:not(.on)]/ptab:hidden">{{ t.label }}</span>
        <b class="tw:py-0 tw:px-5 tw:rounded-[8px] tw:bg-panel-3 tw:text-[10.5px]" v-if="t.count">{{ t.count }}</b>
      </button>
      <span class="grow tw:flex-1"></span>
      <button class="ib tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-white/7 tw:hover:enabled:text-text tw:disabled:opacity-35" title="Скрыть" @click="recOpen = false"><Icon name="x" :size="13" /></button>
    </div>
    <component :is="shown.is" :key="panelMode" :class="shown.class" v-bind="shown.bind" />
  </aside>
</template>
