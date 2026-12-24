<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { draftDirty } from '@shared/extensions/draft'
import { sitesMatch, type BrowserExtension } from '@shared/extensions/model'
import Icon from '../../../components/Icon.vue'
import { extDrafts, extensions, extStates, followExtensions, searchStatus } from '../../../lib/extensions'
import ExtensionEditor from './ExtensionEditor.vue'
import ExtSearchStatus from './ExtSearchStatus.vue'
import { EXT_UI } from './extUi'

/**
 * The Браузер's extensions (a side panel): those of the page shown first, then the others; one opened — its editor.
 * The search's status stays in sight while some extension searches.
 */
const props = defineProps<{ url?: string; tabId?: string }>()
followExtensions()
const openId = ref<string>()

const host = computed(() => {
  try {
    const u = new URL(props.url ?? '')
    return /^https?:$/.test(u.protocol) ? u.host : ''
  } catch {
    return ''
  }
})
const here = computed(() => extensions.value.filter((x) => props.url && sitesMatch(x.sites, props.url)))
const other = computed(() => extensions.value.filter((x) => !here.value.includes(x)))
const searching = computed(() => extensions.value.some((x) => x.on && x.search.on) || !!searchStatus.value.current || searchStatus.value.paused)
/** What an extension has, as tags. */
function tags(x: BrowserExtension): Array<{ text: string; live?: boolean; bad?: boolean }> {
  const st = extStates.value[x.id]
  return [
    ...(draftDirty(extDrafts[x.id], x) ? [{ text: 'не сохранено', bad: true }] : []),
    ...(x.css.trim() ? [{ text: 'CSS' }] : []),
    ...(x.js.trim() ? [{ text: 'JS' }] : []),
    ...(x.background.trim() ? [{ text: st?.state === 'failed' ? 'фон упал' : 'фон', live: st?.state === 'running', bad: st?.state === 'failed' || st?.blocking }] : []),
    ...(x.search.on && x.search.query ? [{ text: 'поиск', live: true }] : []),
  ]
}
async function create(): Promise<void> {
  const x = await window.qa.extensions('put', { sites: host.value ? [host.value] : [], name: host.value ? `Расширение ${host.value}` : 'Новое расширение' })
  openId.value = x.id
}
const toggle = (x: BrowserExtension) => void window.qa.extensions('put', { id: x.id, on: !x.on })
// the page shown is of one extension only: it opens by itself (nothing open)
watch(
  () => props.url,
  () => {
    if (!openId.value && here.value.length === 1) openId.value = here.value[0].id
  },
)
// (the one open removed — back to the list)
watch(extensions, (l) => openId.value && !l.some((x) => x.id === openId.value) && (openId.value = undefined))
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8 tw:min-h-0 tw:pt-8 tw:px-10 tw:pb-12 tw:overflow-auto tw:text-[12.5px]">
    <ExtSearchStatus v-if="searching" />
    <ExtensionEditor v-if="openId" :ext-id="openId" :url="url" :tab-id="tabId" @back="openId = undefined" />
    <template v-else>
      <button :class="EXT_UI.btn" class="tw:self-start" @click="create"><Icon name="plus" :size="13" />Расширение{{ host ? ` для ${host}` : '' }}</button>
      <template v-for="group in [{ cap: 'Для этого сайта', list: here }, { cap: here.length ? 'Другие' : 'Расширения', list: other }]" :key="group.cap">
        <p v-if="group.list.length" :class="EXT_UI.cap">{{ group.cap }}</p>
        <div v-for="x in group.list" :key="x.id" class="tw:flex tw:items-center tw:gap-8 tw:py-6 tw:px-8 tw:border tw:border-border tw:rounded-[6px] tw:cursor-pointer tw:hover:bg-hover" @click="openId = x.id">
          <input type="checkbox" :checked="x.on" title="Включено" @click.stop="toggle(x)" />
          <span class="tw:flex tw:flex-1 tw:flex-col tw:min-w-0">
            <span class="tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap">{{ x.name }}</span>
            <small class="tw:overflow-hidden tw:text-muted tw:text-[11px] tw:text-ellipsis tw:whitespace-nowrap">{{ x.sites.join(', ') || 'сайты не заданы' }}</small>
          </span>
          <span class="tw:inline-flex tw:flex-none tw:gap-3">
            <i v-for="t in tags(x)" :key="t.text" class="tw:[&.live]:bg-hook-live/18 tw:[&.live]:text-hook-live tw:[&.bad]:bg-down/18 tw:[&.bad]:text-down-fg" :class="[EXT_UI.tag, { live: t.live, bad: t.bad }]">{{ t.text }}</i>
          </span>
        </div>
      </template>
      <p v-if="!extensions.length" :class="EXT_UI.empty">
        Расширение — ваш код для сайтов браузера: CSS и JS на их страницах, фон в отдельном процессе (кнопки на панели закладок и на вкладках, свои данные, трафик браузера — заблокировать, перенаправить, поменять заголовки), поиск в ответах сайтов. Хуки стали расширениями.
      </p>
    </template>
  </div>
</template>
