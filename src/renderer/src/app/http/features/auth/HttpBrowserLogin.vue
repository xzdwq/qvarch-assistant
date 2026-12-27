<script setup lang="ts">
/** A request with no authorization of its own: goes in the name of whoever is signed in in the built-in browser, or not. */
import { computed } from 'vue'
import { buildHeaders, buildUrl, DEFAULT_HTTP_SETTINGS, switchDefault, takesBrowserLogin, type HttpFolder, type HttpRequest } from '@shared/http'
import { bringsLogin } from '@shared/graphql/whoAmI'
import { effectiveRequest } from '@shared/httpInherit'
import { resolvedOptions, withOptions } from '@shared/httpOptions'
import { useHttpView } from '../../httpViewContext'
import { HINT } from '../../httpLook'

const props = defineProps<{ req: HttpRequest; folders: HttpFolder[] }>()
const { doc, varMap } = useHttpView().collection
const sent = computed(() => effectiveRequest(props.req, props.folders))
const on = computed({
  get: () => takesBrowserLogin(sent.value),
  // (the same as without it — not kept: the folder's choice goes on working)
  set: (v) => {
    const above = resolvedOptions(props.folders).cookies ?? switchDefault('cookies', props.req.body.mode)
    props.req.options = withOptions(props.req.options, { cookies: v === above ? undefined : v })
  },
})
/** A login in the headers: the browser is not asked by itself then. */
const ownLogin = computed(() => sent.value.options?.cookies === undefined && bringsLogin(buildHeaders(sent.value, varMap.value, doc.settings ?? DEFAULT_HTTP_SETTINGS)))
const host = computed(() => {
  const url = buildUrl(sent.value, varMap.value)
  return URL.canParse(url) ? new URL(url).host : ''
})
const says = computed(() => {
  if (!on.value) return 'Запрос уйдёт без авторизации.'
  if (ownLogin.value) return 'Вход уже задан в заголовках запроса — из браузера он не берётся.'
  return `Запрос уйдёт от имени того, кто вошёл на ${host.value || 'этот сайт'} в разделе «Браузер». Снимите галочку, чтобы проверить без авторизации.`
})
</script>

<template>
  <div class="browserlogin tw:flex tw:flex-col">
    <label class="tw:self-start tw:inline-flex tw:items-center tw:gap-6 tw:text-text-2 tw:text-[12.5px] tw:whitespace-nowrap"><input v-model="on" type="checkbox" />Брать вход из встроенного браузера</label>
    <p :class="HINT">{{ says }}</p>
  </div>
</template>
