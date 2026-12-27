<script setup lang="ts">
/** The OAuth token of the picked environment: until when it is good, got now, forgotten. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { OAuthConfig, TokenAct } from '@shared/httpOauth'
import type { HttpDoc } from '@shared/http'
import { docVarMap } from '@shared/httpEnv'
import { remoteError } from '@shared/remoteError'
import { useHttpView } from '../../httpViewContext'
import { GHOST_BTN } from '../../httpLook'

const props = defineProps<{ oauth: OAuthConfig }>()
const { collection, runner } = useHttpView()
const { doc } = collection
const state = ref<{ expires: number }>()
const busy = ref(false)
const error = ref('')
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
/** The answers come in the order asked: an older one is dropped. */
let asked = 0
async function act(what: TokenAct): Promise<void> {
  const mine = ++asked
  busy.value = what === 'get'
  error.value = ''
  try {
    // (only the variables matter — not the whole collection)
    const got = await window.qa.httpToken(what, plain(props.oauth), plain({ v: 1, items: [], vars: doc.vars, envs: doc.envs, env: doc.env }) as HttpDoc)
    if (mine === asked) state.value = got
  } catch (e) {
    if (mine === asked) error.value = remoteError(e)
  } finally {
    if (mine === asked) busy.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => JSON.stringify([props.oauth, doc.env, docVarMap(doc), runner.running.value]),
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => !busy.value && void act('state'), 300)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(timer))
const says = computed(() => {
  if (busy.value) return 'Получаю токен…'
  if (!state.value) return 'Токена нет — получится при первой отправке'
  const { expires } = state.value
  if (!expires) return 'Токен есть, срок не указан'
  return expires > Date.now() ? `Токен действует до ${new Date(expires).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}, дальше обновится сам` : 'Токен обновится при отправке'
})
</script>

<template>
  <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:whitespace-nowrap">
    <button :class="GHOST_BTN" :disabled="busy" @click="act('get')">Получить токен</button>
    <button v-if="state" :class="GHOST_BTN" :disabled="busy" title="Забыть токен: следующая отправка получит новый" @click="act('forget')">Сбросить</button>
    <span class="tw:min-w-0 tw:truncate tw:text-[12px]" :class="error ? 'tw:text-down-fg' : 'tw:text-muted'" :title="error || says">{{ error || says }}</span>
  </div>
</template>
