<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../../../components/Icon.vue'
import { extensions, searchStatus as status } from '../../../lib/extensions'
import { EXT_UI } from './extUi'

/**
 * The extensions' search in the answers, always in sight while some extension searches: what is looked into now,
 * the queue; «Пропустить» this one, «Стоп» everything.
 */
const kb = (n: number) => (n < 1024 ? `${n} Б` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} КБ` : `${(n / 1024 / 1024).toFixed(1)} МБ`)
const pct = computed(() => (status.value.current ? Math.round((status.value.current.done / Math.max(1, status.value.current.size)) * 100) : 0))
const shortUrl = (u: string) => u.replace(/^https?:\/\/[^/]+/, '') || u
const extName = (id: string) => extensions.value.find((x) => x.id === id)?.name ?? ''
const skip = () => void window.qa.extensions('searchSkip')
const pause = (on: boolean) => void window.qa.extensions('searchPause', on)
</script>

<template>
  <div class="hst tw:group/hst tw:flex tw:flex-col tw:gap-5 tw:py-7 tw:px-9 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-bg" :class="{ run: !!status.current, paused: status.paused }">
    <div class="tw:flex tw:items-center tw:gap-7 tw:min-w-0 tw:whitespace-nowrap">
      <i class="tw:w-8 tw:h-8 tw:rounded-[50%] tw:bg-muted tw:group-[.run]/hst:not-group-[.paused]/hst:bg-hook-live tw:group-[.run]/hst:animate-[Shared-blink-30_1s_ease-in-out_infinite] tw:group-[.paused]/hst:bg-hook-paused"></i>
      <b>{{ status.paused ? 'Поиск остановлен' : status.current ? 'Ищу' : 'Поиск ждёт ответов' }}</b>
      <span class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:text-muted tw:text-[11.5px]">в очереди {{ status.queued }} · проверено {{ status.scanned }} · пропущено {{ status.skipped }} · найдено {{ status.hits }}</span>
      <span class="tw:flex-1"></span>
      <button v-if="status.current" :class="EXT_UI.btn" title="Пропустить этот ответ" @click="skip"><Icon name="chevronRight" :size="12" />Пропустить</button>
      <button v-if="!status.paused" :class="EXT_UI.btn" title="Остановить поиск: очередь сбрасывается, новые ответы не берутся" @click="pause(true)"><Icon name="stop" :size="11" />Стоп</button>
      <button v-else :class="EXT_UI.primary" title="Искать снова" @click="pause(false)"><Icon name="play" :size="11" />Продолжить</button>
    </div>
    <div v-if="status.current" class="tw:grid tw:grid-cols-[auto_minmax(0,1fr)_auto] tw:items-center tw:gap-y-4 tw:gap-x-7 tw:text-[11.5px]" :title="status.current.url">
      <span :class="EXT_UI.tag" class="tw:font-data">{{ status.current.type }}</span>
      <span class="tw:min-w-0 tw:overflow-hidden tw:font-data tw:text-ellipsis tw:whitespace-nowrap">{{ shortUrl(status.current.url) }}</span>
      <span class="tw:text-muted">{{ kb(status.current.size) }} · {{ pct }}% · {{ extName(status.current.hookId) }}</span>
      <span class="tw:col-span-full tw:h-3 tw:rounded-[2px] tw:bg-border tw:overflow-hidden"><i class="tw:block tw:h-full tw:bg-hook-live" :style="{ width: `${pct}%` }"></i></span>
    </div>
    <p v-if="status.note" class="tw:m-0 tw:overflow-hidden tw:text-muted tw:text-[11px] tw:text-ellipsis tw:whitespace-nowrap" :title="status.note">{{ status.note }}</p>
  </div>
</template>
