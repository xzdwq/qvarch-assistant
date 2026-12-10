<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import { hostOf } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'

/**
 * The history in the side panel: by days, searched; a click — a new tab at the end (the panel and the entry stay;
 * a closed tab is taken out of its list); forgotten one by one, by day or by period; kept or not. Narrow — the sites' names hidden.
 */
const { bSettings, visits, closedFound, reopenClosed, histQ, histLimit, histFound, histDays, histGo, histDel, histDelDay, histClear, setHistoryOn } = useBrowserView().history
const hhmm = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
/** A closed tab's time: today — the time, earlier — the day too. */
const closedAt = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? hhmm(t) : new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }))
const search = ref<HTMLInputElement>()
onMounted(() => search.value?.focus())
const row = 'tw:group/hrow tw:grid tw:grid-cols-[44px_minmax(0,1fr)_minmax(0,max-content)_24px] tw:@max-[420px]/hist:grid-cols-[44px_minmax(0,1fr)_24px] tw:items-center tw:gap-10 tw:h-30 tw:px-6 tw:rounded-r2 tw:cursor-pointer tw:hover:bg-white/6'
const time = 'tw:text-muted tw:font-data tw:text-[11.5px]'
const host = 'tw:max-w-200 tw:truncate tw:text-muted tw:text-[12px] tw:@max-[420px]/hist:hidden'
const del = 'tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:opacity-0 tw:hover:bg-white/8 tw:hover:text-text'
const day = 'tw:group/hday tw:sticky tw:top-0 tw:z-1 tw:flex tw:items-center tw:gap-8 tw:h-34 tw:pt-6 tw:px-6 tw:bg-panel tw:text-text-hi tw:text-[12.5px] tw:font-semibold tw:whitespace-nowrap'
</script>

<template>
  <div class="tw:@container/hist tw:flex tw:flex-col tw:min-h-0">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-40 tw:px-10 tw:border-b tw:border-b-border">
      <label class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0 tw:h-28 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-bg tw:text-muted tw:focus-within:border-accent/60">
        <Icon name="search" :size="12" class="tw:flex-none" />
        <input ref="search" v-model="histQ" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:p-0 tw:border-0 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:outline-none" placeholder="Название или адрес" spellcheck="false" />
        <span v-if="histQ" class="tw:flex-none tw:font-data tw:text-[11px]">{{ histFound.length }}</span>
      </label>
      <label class="hsw tw:flex-none tw:inline-flex tw:items-center tw:gap-6 tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap tw:cursor-pointer" :title="bSettings.history ? 'Открытые страницы запоминаются' : 'Открытые страницы не запоминаются'"><input class="tw:hidden" type="checkbox" :checked="bSettings.history" @change="setHistoryOn(($event.target as HTMLInputElement).checked)" /><i class="tw:relative tw:w-28 tw:h-16 tw:rounded-[8px] tw:bg-panel-3 tw:[transition:background_0.15s] tw:[.hsw_input:checked+&]:bg-accent tw:after:content-[''] tw:after:absolute tw:after:top-2 tw:after:left-2 tw:after:w-12 tw:after:h-12 tw:after:rounded-[50%] tw:after:bg-text-2 tw:after:[transition:transform_0.15s] tw:[.hsw_input:checked+&]:after:[transform:translateX(12px)] tw:[.hsw_input:checked+&]:after:bg-white"></i><span class="tw:@max-[420px]/hist:hidden">Сохранять</span></label>
      <button class="tw:flex-none tw:inline-flex tw:items-center tw:gap-3 tw:h-28 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-white/7 tw:hover:enabled:text-text tw:disabled:opacity-40" title="Удалить из истории…" :disabled="!visits.length" @click="histClear"><Icon name="trash" :size="13" /><Icon name="chevronDown" :size="10" /></button>
    </div>
    <p v-if="!bSettings.history" class="tw:flex-none tw:mt-8 tw:mx-10 tw:mb-0 tw:py-6 tw:px-8 tw:rounded-r2 tw:bg-history-off/10 tw:text-text-2 tw:text-[12px]">История не сохраняется: новые страницы не запоминаются. Уже сохранённое осталось — его можно удалить.</p>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:pt-0 tw:px-8 tw:pb-8">
      <!-- the tabs the person closed (the last 20, one per address): a click opens one again in a new tab at the end -->
      <template v-if="closedFound.length">
        <div :class="day"><Icon name="undo" :size="12" class="tw:text-muted" /><span>Недавно закрытые</span><span class="tw:text-muted tw:font-data tw:text-[11px] tw:font-normal">{{ closedFound.length }}</span></div>
        <div v-for="c in closedFound" :key="c.id" :class="row" :title="`${c.url}\nCtrl+Shift+T — последнюю на прежнее место`" @click="reopenClosed(c)">
          <span :class="time">{{ closedAt(c.at) }}</span>
          <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:text-text tw:text-[12.5px] tw:whitespace-nowrap"><img v-if="c.favicon" :src="c.favicon" alt="" class="tw:flex-none tw:w-14 tw:h-14" /><span class="tw:min-w-0 tw:truncate">{{ c.title || c.url }}</span></span>
          <span :class="host">{{ hostOf(c.url) }}</span>
          <span></span>
        </div>
      </template>
      <template v-for="d in histDays" :key="d.k">
        <div :class="day"><span class="tw:first-letter:uppercase">{{ d.title }}</span><span class="tw:text-muted tw:font-data tw:text-[11px] tw:font-normal">{{ d.total }}</span><button :class="del" class="tw:ml-auto tw:group-hover/hday:opacity-100" title="Удалить этот день из истории" @click="histDelDay(d.k, d.title)"><Icon name="trash" :size="12" /></button></div>
        <div v-for="v in d.items" :key="v.id" :class="row" :title="v.url" @click="histGo(v)">
          <span :class="time">{{ hhmm(v.at) }}</span>
          <span class="tw:truncate tw:text-text tw:text-[12.5px]">{{ v.title || v.url }}</span>
          <span :class="host">{{ hostOf(v.url) }}</span>
          <button :class="del" class="tw:group-hover/hrow:opacity-100" title="Удалить из истории" @click.stop="histDel([v.id])"><Icon name="x" :size="12" /></button>
        </div>
      </template>
      <button v-if="histFound.length > histLimit" class="tw:block tw:my-10 tw:mx-auto tw:py-5 tw:px-12 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:hover:enabled:bg-hover" @click="histLimit += 500">Показать ещё ({{ histFound.length - histLimit }})</button>
      <p v-if="!visits.length" class="tw:m-0 tw:p-8 tw:text-muted tw:text-[11.5px]">{{ bSettings.history ? 'История пуста. Здесь появятся страницы, которые вы открываете, — по дням, со временем открытия.' : 'История пуста и не сохраняется.' }}</p>
      <p v-else-if="!histFound.length" class="tw:m-0 tw:p-8 tw:text-muted tw:text-[11.5px]">Ничего не нашлось</p>
    </div>
    <p class="tw:flex-none tw:m-0 tw:py-6 tw:px-12 tw:border-t tw:border-t-border tw:text-muted tw:text-[11px]">Клик — в новой вкладке в конце. Хранится 90 дней, только на этом компьютере.</p>
  </div>
</template>
