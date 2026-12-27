<script setup lang="ts">
/** The request's kept runs: one picked is shown in the answer's place; the history kept or not, cleared. */
import { ref, watch } from 'vue'
import { remoteError } from '@shared/remoteError'
import type { HttpRequest } from '@shared/http'
import type { HttpHistoryItem } from '@shared/httpAnswer'
import { sizeLabel, statusClass } from '@shared/httpCollection'
import Icon from '../../../../components/Icon.vue'
import Popover from '../../../../components/Popover.vue'
import { useHttpView } from '../../httpViewContext'
import { HINT, ICON_BTN, MENU, MENU_ROW, STATUS } from '../../httpLook'
import { whenLabel } from '../../whenLabel'

const props = defineProps<{ req: HttpRequest }>()
const { collection, runner } = useHttpView()
const { doc } = collection
const { past, showPast, forgetPast } = runner
const open = ref(false)
const btn = ref<HTMLElement>()
const items = ref<HttpHistoryItem[]>([])
const error = ref('')
async function load(): Promise<void> {
  error.value = ''
  try {
    items.value = await window.qa.httpHistory(props.req.id)
  } catch (e) {
    error.value = remoteError(e)
  }
}
watch(open, (on) => void (on && load()))
async function pick(id: string): Promise<void> {
  open.value = false
  await showPast(id)
}
async function clear(all: boolean): Promise<void> {
  if (all && !confirm('Удалить историю ответов всех запросов?')) return
  await window.qa.httpHistoryClear(all ? undefined : props.req.id)
  forgetPast()
  await load()
}
const height = (room: number) => Math.min(420, room)
</script>

<template>
  <button ref="btn" :class="[ICON_BTN, { on: open || past }]" title="История ответов" @click="open = !open"><Icon name="history" :size="14" /></button>
  <Popover v-model:open="open" :anchor="btn" :width="360" :chrome="0" :max-height="height" :class="MENU">
    <button v-for="i in items" :key="i.id" :class="[MENU_ROW, { cur: past?.item.id === i.id }]" :title="`${i.method} ${i.url}${i.error ? `\n${i.error}` : ''}`" @click="pick(i.id)">
      <b v-if="i.status" :class="[STATUS, statusClass(i.status)]">{{ i.status }}</b><b v-else :class="[STATUS, 'e5']">—</b>
      <span class="tw:flex-none tw:font-data tw:text-[12px]">{{ whenLabel(i.at) }}</span>
      <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-muted tw:text-[12px]">{{ i.error ?? `${i.time} мс · ${sizeLabel(i.size ?? 0)}` }}</span>
      <span v-if="i.env" class="tw:flex-none tw:max-w-[30%] tw:truncate tw:text-dim tw:text-[11px]">{{ i.env }}</span>
    </button>
    <p v-if="error" class="tw:m-8 tw:text-down-fg tw:text-[12px]">{{ error }}</p>
    <p v-else-if="!items.length" :class="HINT" class="tw:[&&]:m-8">{{ doc.settings?.history ? 'Пока пусто — здесь будут ответы этого запроса' : 'История выключена' }}</p>
    <div class="tw:flex-none tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
    <label v-if="doc.settings" :class="MENU_ROW" title="Последние 20 ответов каждого запроса, не дольше 30 дней; хранятся зашифрованными"><input v-model="doc.settings.history" type="checkbox" />Хранить историю ответов</label>
    <button :class="MENU_ROW" :disabled="!items.length" class="tw:disabled:opacity-45" @click="clear(false)"><Icon name="trash" :size="12" />Очистить у этого запроса</button>
    <button :class="MENU_ROW" @click="clear(true)"><Icon name="trash" :size="12" />Очистить всю историю…</button>
  </Popover>
</template>
