<script setup lang="ts">
/** What every request goes with: the User-Agent, the time to wait, the headers. */
import KvEditor from '../../../../components/KvEditor.vue'
import { TIMEOUT_LIMITS } from '@shared/httpOptions'
import { HINT } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'

const { doc } = useHttpView().collection
/** «{{имя}}» as text (a mustache inside a mustache would close it). */
const VAR = '{{имя}}'
const LINE = 'tw:flex tw:items-center tw:gap-8 tw:mb-6 tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap'
const FIELD = 'tw:flex-1 tw:min-w-0 tw:h-26 tw:font-data tw:text-[12px]'
</script>

<template>
  <template v-if="doc.settings">
    <div class="cap tw:mb-6">Для всех запросов</div>
    <label :class="LINE">User-Agent <input v-model="doc.settings.userAgent" :class="FIELD" spellcheck="false" placeholder="Qvarch-HTTP/1.0" /></label>
    <label :class="LINE">Ждать ответа, с <input v-model.number="doc.settings.timeoutSec" :class="FIELD" type="number" :min="TIMEOUT_LIMITS.min" :max="TIMEOUT_LIMITS.max" /></label>
    <div class="cap tw:mb-6">Общие заголовки</div>
    <KvEditor :rows="doc.settings.headers" key-hint="заголовок" />
    <p :class="HINT">Заголовок, заданный в самом запросе, важнее общего. Переменные {{ VAR }} работают и здесь.</p>
  </template>
</template>
