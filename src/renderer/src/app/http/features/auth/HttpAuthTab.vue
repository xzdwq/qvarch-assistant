<script setup lang="ts">
/** The authorization of a request or a folder: its kind, the kind's fields; the one taken from a folder — named. */
import { computed, ref } from 'vue'
import type { HttpFolder, HttpRequest } from '@shared/http'
import { API_KEY_IN, HTTP_AUTH, HTTP_AUTH_TYPES, setAuthType, type HttpAuth, type HttpAuthType } from '@shared/httpAuth'
import { resolvedAuth } from '@shared/httpInherit'
import { OAUTH_FLOW, OAUTH_FLOWS, OAUTH_SERVER, OAUTH_SERVERS, oauthFields } from '@shared/httpOauth'
import Icon from '../../../../components/Icon.vue'
import HttpBrowserLogin from './HttpBrowserLogin.vue'
import HttpTokenState from './HttpTokenState.vue'
import { useHttpView } from '../../httpViewContext'
import { HINT, ICON_BTN, SEG, SEG_BTN } from '../../httpLook'

const props = defineProps<{ auth: HttpAuth; folders: HttpFolder[]; req?: HttpRequest }>()
const { sel } = useHttpView().collection
interface Field {
  at: Record<string, string>
  key: string
  label: string
  hint?: string
  secret?: boolean
}
const own = () => props.auth as unknown as Record<string, string>
/** What each kind asks for. */
const FIELDS: Record<HttpAuthType, () => Field[]> = {
  inherit: () => [],
  none: () => [],
  bearer: () => [{ at: own(), key: 'token', label: 'Токен', hint: '{{token}}', secret: true }],
  basic: () => [
    { at: own(), key: 'user', label: 'Логин' },
    { at: own(), key: 'pass', label: 'Пароль', secret: true },
  ],
  apikey: () => {
    const at = props.auth.apiKey as unknown as Record<string, string> | undefined
    return at ? [{ at, key: 'name', label: 'Имя' }, { at, key: 'value', label: 'Значение', secret: true }] : []
  },
  oauth2: () => {
    const o = props.auth.oauth
    return o ? oauthFields(o).map((f) => ({ at: o as unknown as Record<string, string>, key: f.key, label: f.label, hint: f.hint, secret: f.secret })) : []
  },
}
const fields = computed(() => FIELDS[props.auth.type]())
/** The secrets shown for a moment (the eye). */
const shown = ref(false)
/** (a variable's name is no secret) */
const hidden = (f: Field) => !!f.secret && !shown.value && !/^\s*\{\{[^}]*\}\}\s*$/.test(f.at[f.key] ?? '')
const taken = computed(() => (props.auth.type === 'inherit' ? resolvedAuth(undefined, props.folders) : undefined))
/** No authorization in effect: the browser's may be taken. */
const nothing = computed(() => (taken.value?.auth ?? props.auth).type === 'none')
/** The OAuth settings in effect here. */
const oauth = computed(() => {
  const a = taken.value?.auth ?? props.auth
  return a.type === 'oauth2' ? a.oauth : undefined
})
const KEY_IN = { header: 'В заголовке', query: 'В адресе' } satisfies Record<(typeof API_KEY_IN)[number], string>
</script>

<template>
  <div class="auth tw:flex tw:flex-col tw:gap-8">
    <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0">
      <span :class="SEG"><button v-for="a in HTTP_AUTH_TYPES" :key="a" :class="[SEG_BTN, { on: auth.type === a }]" @click="setAuthType(auth, a)">{{ HTTP_AUTH[a].label }}</button></span>
      <button v-if="fields.some((f) => f.secret)" :class="ICON_BTN" :title="shown ? 'Скрыть секреты' : 'Показать секреты'" @click="shown = !shown"><Icon :name="shown ? 'eyeOff' : 'eye'" :size="13" /></button>
    </div>
    <template v-if="auth.type === 'oauth2' && auth.oauth">
      <div class="tw:flex tw:flex-wrap tw:gap-8">
        <span :class="SEG"><button v-for="s in OAUTH_SERVERS" :key="s" :class="[SEG_BTN, { on: auth.oauth.server === s }]" @click="auth.oauth.server = s">{{ OAUTH_SERVER[s].label }}</button></span>
        <span :class="SEG"><button v-for="f in OAUTH_FLOWS" :key="f" :class="[SEG_BTN, { on: auth.oauth.flow === f }]" :title="OAUTH_FLOW[f].title" @click="auth.oauth.flow = f">{{ OAUTH_FLOW[f].label }}</button></span>
      </div>
    </template>
    <span v-if="auth.type === 'apikey' && auth.apiKey" :class="SEG"><button v-for="p in API_KEY_IN" :key="p" :class="[SEG_BTN, { on: auth.apiKey.in === p }]" @click="auth.apiKey.in = p">{{ KEY_IN[p] }}</button></span>
    <label v-for="f in fields" :key="`${auth.type}-${f.key}`" class="tw:grid tw:grid-cols-[110px_minmax(0,1fr)] tw:items-center tw:gap-10 tw:max-w-620 tw:text-text-2 tw:text-[12.5px]">
      <span class="tw:truncate">{{ f.label }}</span>
      <input v-model="f.at[f.key]" class="tw:min-w-0 tw:font-data" :type="hidden(f) ? 'password' : 'text'" :placeholder="f.hint" spellcheck="false" autocomplete="off" />
    </label>
    <p v-if="taken" :class="HINT">
      <template v-if="taken.from">Действует авторизация папки <button class="tw:p-0 tw:border-0 tw:bg-transparent tw:text-info-fg tw:text-[12px]" @click="sel = taken.from.id">«{{ taken.from.name }}»</button>: {{ HTTP_AUTH[taken.auth.type].label }}</template>
      <template v-else>Ни одна папка выше не задаёт авторизацию.</template>
    </p>
    <HttpBrowserLogin v-if="req && nothing" :req="req" :folders="folders" />
    <HttpTokenState v-if="oauth" :oauth="oauth" />
    <p v-if="fields.length" :class="HINT">Заголовок, заданный на вкладке «Заголовки», важнее. Токены, пароли и ключи хранятся зашифрованными.</p>
  </div>
</template>
