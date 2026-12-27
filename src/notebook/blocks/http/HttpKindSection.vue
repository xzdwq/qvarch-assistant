<script setup lang="ts">
/** A request block's kind, sign-in and time (the gear's section): HTTP or GraphQL; the built-in browser's sign-in; how long it waits and listens. */
import { SEG, SEG_BTN } from '@renderer/app/http/httpLook'
import type { HttpKindSetting } from '../../ui/blockSettings'

const props = defineProps<{ setting: HttpKindSetting }>()
const KINDS = [
  { graphql: false, label: 'HTTP' },
  { graphql: true, label: 'GraphQL' },
] as const
const TIMEOUT_MAX = 3600
function setTimeoutOf(e: Event): void {
  const el = e.target as HTMLInputElement
  const sec = Math.floor(Number(el.value))
  const next = sec > 0 ? Math.min(TIMEOUT_MAX, sec) : undefined
  el.value = next ? String(next) : ''
  props.setting.setTimeout(next)
}
const leave = (e: KeyboardEvent) => (e.target as HTMLInputElement).blur()
const ROW = 'tw:flex tw:items-center tw:gap-6 tw:text-text tw:text-[12px] tw:whitespace-nowrap'
</script>

<template>
  <span :class="SEG"><button v-for="k in KINDS" :key="k.label" :class="[SEG_BTN, { on: setting.graphql === k.graphql }]" @click="setting.setGraphql(k.graphql)">{{ k.label }}</button></span>
  <label class="tw:flex tw:items-center tw:gap-6 tw:text-text tw:text-[12px] tw:whitespace-nowrap" title="Если авторизации в заголовках нет, запрос уйдёт от имени того, кто вошёл на этот сайт. Раздел «Браузер» и браузеры в заметках — один профиль: вход в любом из них виден всем"><input type="checkbox" :checked="setting.login" @change="setting.setLogin(($event.target as HTMLInputElement).checked)" />Вход из встроенного браузера</label>
  <label :class="ROW" title="Сколько ждать ответа, а у SSE и WebSocket — ещё и сколько слушать. Пусто: ответ — время из настроек раздела HTTP, SSE — столько же, WebSocket — 10 с">Время, с<input class="tw:w-80 tw:h-24 tw:py-0 tw:px-6 tw:border tw:border-line-field tw:rounded-[4px] tw:bg-field tw:text-text tw:[font:inherit]" type="number" min="1" :max="TIMEOUT_MAX" placeholder="обычное" :value="setting.timeout ?? ''" @change="setTimeoutOf" @keydown.enter.prevent="leave" /></label>
  <label :class="ROW" title="Для SSE и WebSocket: поток идёт, пока не нажмёте «Стоп» или его не закроет сервер. «Выполнить всё», расписание и ИИ слушают только заданное время"><input type="checkbox" :checked="setting.live" @change="setting.setLive(($event.target as HTMLInputElement).checked)" />Слушать поток до остановки</label>
</template>
