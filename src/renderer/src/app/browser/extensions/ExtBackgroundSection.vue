<script setup lang="ts">
import { computed } from 'vue'
import type { BackgroundStateName } from '@shared/extensions/api'
import type { BrowserExtension } from '@shared/extensions/model'
import CodeArea from '../../../components/CodeArea.vue'
import Icon from '../../../components/Icon.vue'
import { extStates } from '../../../lib/extensions'
import ExtApiHelp from './ExtApiHelp.vue'
import ExtConsole from './ExtConsole.vue'
import { EXT_UI } from './extUi'

/**
 * An extension's background: its code (a process of its own while the extension is on), whether its traffic goes
 * through it only, how it is now (its error, its traffic handlers, the traffic it blocks), restarted by hand; its
 * console.
 */
const props = defineProps<{ draft: BrowserExtension }>()
/** How a background's state reads. */
const STATE_TEXT: Record<BackgroundStateName, string> = { off: 'не запущен', starting: 'запускается', running: 'работает', failed: 'упал' }
const st = computed(() => extStates.value[props.draft.id])
const restart = () => void window.qa.extensions('restart', props.draft.id)
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8">
    <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:text-[12px]">
      <i class="tw:flex-none tw:w-8 tw:h-8 tw:rounded-[50%] tw:bg-muted tw:[&.running]:bg-up tw:[&.starting]:bg-warn tw:[&.failed]:bg-down" :class="st?.state"></i>
      <span class="tw:whitespace-nowrap">Фон {{ STATE_TEXT[st?.state ?? 'off'] }}</span>
      <span v-if="st?.handlers" class="tw:text-muted tw:whitespace-nowrap">· обработчиков трафика: {{ st.handlers }}</span>
      <span v-if="st?.blocking" class="tw:text-down-fg tw:whitespace-nowrap" title="Фон не работает, а трафик идёт только через расширение">· трафик сайтов заблокирован</span>
      <span class="tw:flex-1"></span>
      <button :class="EXT_UI.btn" :disabled="!draft.on || !draft.background.trim()" title="Запустить фон заново (сохранённый код)" @click="restart"><Icon name="refresh" :size="12" />Перезапустить</button>
    </div>
    <pre v-if="st?.error" class="tw:m-0 tw:p-6 tw:max-h-120 tw:overflow-auto tw:border tw:border-down/40 tw:rounded-[6px] tw:bg-down/8 tw:text-down-fg tw:font-data tw:text-[11px] tw:whitespace-pre-wrap tw:break-all">{{ st.error }}</pre>
    <div class="ed"><CodeArea v-model="draft.background" lang="javascript" :min-height="120" placeholder="ext.ui.set('hello', { icon: 'zap', title: 'Привет' }); ext.ui.onClick('hello', (tabId) => console.log(tabId))" /></div>
    <label :class="EXT_UI.check" title="Пока фон не работает (упал, запускается, не ответил за 2 с), запросы, которые он смотрит, блокируются — до его запуска: все запросы страниц его сайтов (сайты не заданы — все)"><input v-model="draft.strict" type="checkbox" />Трафик только через расширение</label>
    <ExtApiHelp part="background" />
    <ExtConsole :ext-id="draft.id" />
  </div>
</template>

<style scoped src="./ExtensionEditor.css"></style>
