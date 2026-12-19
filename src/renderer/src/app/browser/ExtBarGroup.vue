<script setup lang="ts">
/**
 * One extension's part of the bookmarks bar: its buttons, folded into one by the person (the puzzle — a click
 * unfolds them) or shown with a small fold button in front; its site kept in the background — «Открыть во вкладке».
 */
import { computed } from 'vue'
import type { ExtControl } from '@shared/extensions/controls'
import type { BrowserExtension } from '@shared/extensions/model'
import Icon from '../../components/Icon.vue'
import { foldExtension, openKeptPage } from '../../lib/extensions'
import ExtButton from './ExtButton.vue'

const props = defineProps<{ ext?: BrowserExtension; controls: ExtControl[]; tabId?: string }>()
const name = computed(() => props.ext?.name ?? 'Расширение')
/** Something to fold: several buttons, or one with the page's button beside it. */
const foldable = computed(() => !!props.ext && props.controls.length + (props.ext.keepOpen ? 1 : 0) > 1)
const folded = computed(() => foldable.value && !!props.ext?.folded)
const small = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:h-24 tw:min-w-16 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-dim tw:hover:bg-white/10 tw:hover:text-text'
</script>

<template>
  <span class="tw:inline-flex tw:flex-none tw:items-center tw:gap-2">
    <button v-if="folded" :class="small" class="tw:min-w-24 tw:text-muted" :title="`«${name}» — показать кнопки`" @click.stop="foldExtension(ext!.id, false)"><Icon name="puzzle" :size="13" /></button>
    <template v-else>
      <button v-if="foldable" :class="small" :title="`«${name}» — свернуть кнопки в одну`" @click.stop="foldExtension(ext!.id, true)"><Icon name="chevronLeft" :size="11" /></button>
      <ExtButton v-for="c in controls" :key="`${c.extId}|${c.tabId ?? ''}|${c.id}`" :control="c" :tab-id="tabId" />
      <button v-if="ext?.keepOpen" :class="small" class="tw:min-w-24" :title="`Открыть сайт «${name}» во вкладке (закрытая вкладка вернётся в фон — музыка не прервётся)`" @click.stop="openKeptPage(ext.id)"><Icon name="external" :size="12" /></button>
    </template>
  </span>
</template>
