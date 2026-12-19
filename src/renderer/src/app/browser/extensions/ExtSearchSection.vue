<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { dispatchBrowserEvent } from '@shared/browser'
import { HOOK_TYPES, type HookHit, type HookResType } from '@shared/hooks'
import type { BrowserExtension } from '@shared/extensions/model'
import { EXT_UI } from './extUi'

/**
 * An extension's search in its sites' answers: what to look for, in which answers; what it found (kept; a click —
 * the address copied).
 */
const props = defineProps<{ draft: BrowserExtension }>()
const emit = defineEmits<{ flash: [text: string] }>()
const hits = shallowRef<HookHit[]>([])
watch(
  () => props.draft.id,
  (id) => {
    hits.value = []
    void window.qa.extensions('hits', id).then((l) => props.draft.id === id && (hits.value = l))
  },
  { immediate: true },
)
const off = window.qa.onBrowser((...e) => dispatchBrowserEvent({ extHits: (p) => p.extId === props.draft.id && (hits.value = p.hits) }, ...e))
onBeforeUnmount(off)

function setType(t: HookResType, on: boolean): void {
  const s = props.draft.search
  s.types = on ? [...new Set([...s.types, t])] : s.types.filter((x) => x !== t)
}
const shortUrl = (u: string) => u.replace(/^https?:\/\/[^/]+/, '') || u
async function copyHits(): Promise<void> {
  const d = props.draft
  const text = [`«${d.name}» (${d.sites.join(', ')}) · поиск: ${d.search.query} · найдено: ${hits.value.length}`, ...hits.value.map((h) => `${h.method} ${h.url} [${h.type}${h.status ? ` ${h.status}` : ''}] строка ${h.line}:${h.col}\n  …${h.snippet}…`)].join('\n')
  await navigator.clipboard.writeText(text)
  emit('flash', 'Найденное скопировано')
}
const clear = () => void window.qa.extensions('clearHits', props.draft.id)
const copyUrl = (u: string) => void navigator.clipboard.writeText(u).then(() => emit('flash', 'Адрес скопирован'))
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8">
    <div class="tw:flex tw:items-end tw:gap-8">
      <label :class="EXT_UI.check"><input v-model="draft.search.on" type="checkbox" />искать</label>
      <input v-model="draft.search.query" :class="EXT_UI.field" class="tw:flex-1 tw:min-w-0" spellcheck="false" :placeholder="draft.search.regex ? '/token&quot;:&quot;(\\w+)/' : 'текст для поиска'" />
      <label :class="EXT_UI.check" title="Регулярное выражение (/…/flags)"><input v-model="draft.search.regex" type="checkbox" />.*</label>
      <label :class="EXT_UI.check" title="Учитывать регистр"><input v-model="draft.search.caseSensitive" type="checkbox" />Aa</label>
    </div>
    <div class="tw:flex tw:flex-wrap tw:gap-4">
      <label v-for="t in HOOK_TYPES" :key="t.id" class="tw:inline-flex tw:items-center tw:gap-4 tw:py-2 tw:px-8 tw:border tw:border-border-2 tw:rounded-[12px] tw:text-muted tw:text-[11.5px] tw:cursor-pointer tw:[&.on]:border-accent/60 tw:[&.on]:bg-accent/16 tw:[&.on]:text-accent-fg" :class="{ on: draft.search.types.includes(t.id) }"><input class="tw:hidden" type="checkbox" :checked="draft.search.types.includes(t.id)" @change="setType(t.id, ($event.target as HTMLInputElement).checked)" />{{ t.label }}</label>
    </div>
    <div class="tw:flex tw:items-end tw:gap-8">
      <label :class="EXT_UI.label" class="tw:flex-1">Адрес содержит<input v-model="draft.search.urlHas" :class="EXT_UI.field" spellcheck="false" placeholder="/api/ (пусто — любые)" /></label>
      <label :class="EXT_UI.label" class="tw:w-100">Не больше, МБ<input v-model.number="draft.search.maxMb" :class="EXT_UI.field" type="number" min="1" max="200" /></label>
    </div>

    <p :class="EXT_UI.cap">
      Найдено <b>{{ hits.length }}</b><span class="tw:flex-1"></span>
      <button v-if="hits.length" :class="EXT_UI.icon" class="tw:h-20 tw:text-[11px] tw:normal-case" @click="copyHits">копировать</button>
      <button v-if="hits.length" :class="EXT_UI.icon" class="tw:h-20 tw:text-[11px] tw:normal-case" @click="clear">очистить</button>
    </p>
    <div class="tw:flex tw:flex-col tw:gap-4">
      <div v-for="h in hits" :key="h.id" class="tw:flex tw:flex-col tw:gap-3 tw:py-5 tw:px-7 tw:border tw:border-border tw:rounded-[6px] tw:cursor-copy tw:hover:bg-hover" :title="`${h.method} ${h.url}\nстрока ${h.line}, символ ${h.col} · ${new Date(h.at).toLocaleString('ru-RU')}`" @click="copyUrl(h.url)">
        <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0">
          <span :class="EXT_UI.tag" class="tw:font-data">{{ h.type }}</span><span v-if="h.status" class="tw:text-muted tw:text-[11.5px]">{{ h.status }}</span>
          <span class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:font-data tw:text-ellipsis tw:whitespace-nowrap">{{ shortUrl(h.url) }}</span><span class="tw:text-muted tw:text-[11.5px]">{{ h.line }}:{{ h.col }}</span>
        </div>
        <code class="tw:overflow-hidden tw:text-text-2 tw:font-data tw:text-[11px] tw:text-ellipsis tw:whitespace-nowrap">{{ h.snippet.slice(0, h.mAt) }}<mark class="tw:rounded-[2px] tw:bg-hook-match/35 tw:text-text">{{ h.snippet.slice(h.mAt, h.mAt + h.mLen) }}</mark>{{ h.snippet.slice(h.mAt + h.mLen) }}</code>
      </div>
      <p v-if="!hits.length" :class="EXT_UI.empty">{{ draft.search.on && draft.search.query ? 'Пока ничего — откройте или обновите страницы сайта' : 'Включите поиск и задайте, что искать' }}</p>
    </div>
  </div>
</template>
