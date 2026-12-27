<script setup lang="ts">
/** How a request (or every request of a folder) is sent; what is not set here — as in the folder above. */
import { computed, ref } from 'vue'
import { switchDefault, type HttpFolder, type HttpRequest } from '@shared/http'
import { resolvedAuth } from '@shared/httpInherit'
import { CERT_KINDS, CERT_LABEL, HTTP_SWITCH_IDS, HTTP_SWITCHES, newCert, resolvedOptions, STREAM_LIMIT_IDS, STREAM_LIMIT_LABEL, STREAM_LIMITS, streamLimitOf, TIMEOUT_LIMITS, timeoutOf, withOptions, type CertKind, type HttpCert, type HttpOptions, type HttpSwitch } from '@shared/httpOptions'
import Icon from '../../../../components/Icon.vue'
import { HINT, ICON_BTN, SEG, SEG_BTN } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'

const props = defineProps<{ node: HttpRequest | HttpFolder; folders: HttpFolder[] }>()
const { doc } = useHttpView().collection
const own = computed(() => props.node.options ?? {})
/** What is in effect above this node. */
const above = computed(() => resolvedOptions(props.folders))
/** Set, or taken away (undefined — as above). */
const set = (o: Partial<HttpOptions>) => void (props.node.options = withOptions(props.node.options, o))
const yes = (on: boolean) => (on ? 'да' : 'нет')
/** (a body that goes by the browser's sign-in does so only with no authorization set) */
const mode = computed(() => (props.node.type === 'request' && resolvedAuth(props.node.auth, props.folders).auth.type === 'none' ? props.node.body.mode : 'none'))
const switchAbove = (k: HttpSwitch) => above.value[k] ?? switchDefault(k, mode.value)
const CHOICES = [undefined, true, false] as const
const FILES: Record<CertKind, Array<{ key: 'file' | 'key'; label: string }>> = {
  none: [],
  pfx: [{ key: 'file', label: 'Файл .pfx / .p12' }],
  pem: [
    { key: 'file', label: 'Сертификат .pem' },
    { key: 'key', label: 'Ключ .pem' },
  ],
}
async function pick(cert: HttpCert, key: 'file' | 'key'): Promise<void> {
  cert[key] = (await window.qa.httpPickFile()) ?? cert[key]
}
const shown = ref(false)
const ROW = 'tw:grid tw:grid-cols-[230px_minmax(0,1fr)] tw:items-center tw:gap-10 tw:min-h-28 tw:text-text-2 tw:text-[12.5px]'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8">
    <label :class="ROW"><span class="tw:truncate">Ждать ответа, с</span>
      <input class="tw:w-120 tw:h-26 tw:font-data" type="number" :min="TIMEOUT_LIMITS.min" :max="TIMEOUT_LIMITS.max" :value="own.timeoutSec ?? ''" :placeholder="String(above.timeoutSec ?? doc.settings?.timeoutSec ?? '')" @change="set({ timeoutSec: timeoutOf(($event.target as HTMLInputElement).value) })" />
    </label>
    <label v-for="k in STREAM_LIMIT_IDS" :key="k" :class="ROW" title="Для ответа, который идёт сообщениями: SSE и WebSocket. Не задано — пока вы его не остановите, а в прогоне, заметке и у ИИ — пока сервер не закроет или не выйдет время"><span class="tw:truncate">{{ STREAM_LIMIT_LABEL[k] }}</span>
      <input class="tw:w-120 tw:h-26 tw:font-data" type="number" :min="STREAM_LIMITS[k].min" :max="STREAM_LIMITS[k].max" :value="own[k] ?? ''" :placeholder="String(above[k] ?? 'без предела')" @change="set({ [k]: streamLimitOf(k, ($event.target as HTMLInputElement).value) })" />
    </label>
    <div v-for="k in HTTP_SWITCH_IDS" :key="k" :class="ROW" :title="HTTP_SWITCHES[k].hint">
      <span class="tw:truncate">{{ HTTP_SWITCHES[k].label }}</span>
      <span :class="[SEG, 'tw:justify-self-start']"><button v-for="c in CHOICES" :key="String(c)" :class="[SEG_BTN, { on: own[k] === c }]" @click="set({ [k]: c })">{{ c === undefined ? `${folders.length ? 'Как в папке' : 'По умолчанию'}: ${yes(switchAbove(k))}` : c ? 'Да' : 'Нет' }}</button></span>
    </div>
    <div :class="ROW">
      <span class="tw:truncate">Сертификат клиента</span>
      <span :class="[SEG, 'tw:justify-self-start']">
        <button :class="[SEG_BTN, { on: !own.cert }]" @click="set({ cert: undefined })">{{ folders.length ? 'Как в папке' : 'По умолчанию' }}: {{ above.cert && above.cert.kind !== 'none' ? CERT_LABEL[above.cert.kind] : 'нет' }}</button>
        <button v-for="k in CERT_KINDS" :key="k" :class="[SEG_BTN, { on: own.cert?.kind === k }]" @click="set({ cert: { ...newCert(), ...own.cert, kind: k } })">{{ CERT_LABEL[k] }}</button>
      </span>
    </div>
    <template v-if="own.cert && own.cert.kind !== 'none'">
      <div v-for="f in FILES[own.cert.kind]" :key="f.key" :class="ROW">
        <span class="tw:truncate">{{ f.label }}</span>
        <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:max-w-620">
          <input v-model="own.cert[f.key]" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:font-data tw:text-[12px]" placeholder="путь к файлу · {{переменная}}" spellcheck="false" autocomplete="off" />
          <button :class="ICON_BTN" title="Выбрать файл" @click="pick(own.cert, f.key)"><Icon name="paperclip" :size="14" /></button>
        </span>
      </div>
      <div :class="ROW">
        <span class="tw:truncate">Пароль</span>
        <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:max-w-620">
          <input v-model="own.cert.pass" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:font-data tw:text-[12px]" :type="shown ? 'text' : 'password'" placeholder="если есть" spellcheck="false" autocomplete="off" />
          <button :class="ICON_BTN" :title="shown ? 'Скрыть' : 'Показать'" @click="shown = !shown"><Icon :name="shown ? 'eyeOff' : 'eye'" :size="13" /></button>
        </span>
      </div>
    </template>
    <p :class="HINT">Куки встроенного браузера: запрос уйдёт от имени того, кто вошёл на этот сайт в разделе «Браузер»; куки из ответа туда не попадают. GraphQL без своей авторизации берёт их сам, «Нет» это отключает. Пароль сертификата хранится зашифрованным.</p>
  </div>
</template>
