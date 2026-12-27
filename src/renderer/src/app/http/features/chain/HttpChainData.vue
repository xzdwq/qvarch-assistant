<script setup lang="ts">
/** The data table: the folder goes through once for each of its rows. */
import type { HttpChainRun } from '@shared/httpChainPlan'
import CodeArea from '../../../../components/CodeArea.vue'
import Icon from '../../../../components/Icon.vue'
import { GHOST_BTN, HINT } from '../../httpLook'

defineProps<{ run: HttpChainRun; error?: string }>()
const emit = defineEmits<{ set: [o: Partial<HttpChainRun>] }>()
/** (a table typed in is meant to be used) */
const put = (data: string, was: string | undefined) => emit('set', { data, ...(was?.trim() ? {} : { dataOn: !!data.trim() }) })
function fromFile(): void {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,.tsv,.json,.txt' })
  input.onchange = async () => {
    const f = input.files?.[0]
    if (f) emit('set', { data: await f.text(), dataOn: true })
  }
  input.click()
}
const CHECK = 'tw:flex-none tw:inline-flex tw:items-center tw:gap-6 tw:text-text-2 tw:text-[12.5px]'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6">
    <div class="tw:flex tw:items-center tw:gap-14 tw:whitespace-nowrap tw:min-w-0">
      <label :class="CHECK"><input type="checkbox" :checked="run.dataOn" @change="emit('set', { dataOn: ($event.target as HTMLInputElement).checked })" />По строкам таблицы</label>
      <label :class="CHECK" title="Остановка заканчивает только свою строку, остальные выполняются"><input type="checkbox" :checked="run.rowsGoOn" @change="emit('set', { rowsGoOn: ($event.target as HTMLInputElement).checked })" />Упала строка — идти дальше</label>
      <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-right tw:text-down-fg tw:text-[12px]" :title="error">{{ error }}</span>
      <button :class="GHOST_BTN" @click="fromFile"><Icon name="paperclip" :size="12" />Из файла</button>
    </div>
    <CodeArea :model-value="run.data ?? ''" :lang="run.data?.trim().startsWith('[') ? 'json' : 'text'" :min-height="90" placeholder="id,name&#10;1,Первый&#10;2,Второй" @user-edit="(v: string) => put(v, run.data)" />
    <p :class="HINT" class="tw:[&&]:mt-0">CSV с именами в первой строке или JSON-список объектов. Имена — это переменные запросов папки, они важнее остальных.</p>
  </div>
</template>
