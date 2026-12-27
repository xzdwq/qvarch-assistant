<script setup lang="ts">
/** What a WebSocket request sends: the subprotocols offered, the messages — by themselves at the start or by a button. */
import { computed, ref } from 'vue'
import type { HttpRequest } from '@shared/http'
import { varHints } from '@shared/httpEnv'
import { remoteError } from '@shared/remoteError'
import CodeArea from '../../../../components/CodeArea.vue'
import Icon from '../../../../components/Icon.vue'
import { varCompletion } from '../../../../lib/httpVarCompletion'
import { GHOST_BTN, HINT, ICON_BTN } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'

const props = defineProps<{ req: HttpRequest }>()
const { collection, runner } = useHttpView()
const { doc } = collection
const { live, say } = runner
/** (made when the tab opens: `prepare`) */
const socket = computed(() => props.req.socket!)
const EXTENSIONS = [varCompletion(() => varHints(doc))]
const langOf = (text: string) => (/^\s*[[{]/.test(text) ? 'json' : 'text')
const add = () => void socket.value.messages.push({ text: '', auto: !socket.value.messages.length })
const error = ref('')
async function send(text: string): Promise<void> {
  error.value = ''
  try {
    await say(text)
  } catch (e) {
    error.value = remoteError(e)
  }
}
</script>

<template>
  <div class="socket tw:flex tw:flex-col tw:gap-8">
    <label class="tw:flex tw:items-center tw:gap-10 tw:text-text-2 tw:text-[12.5px]" title="Заголовок Sec-WebSocket-Protocol: через запятую">
      <span class="tw:flex-none">Подпротоколы</span>
      <input v-model="socket.protocols" class="tw:flex-1 tw:min-w-0 tw:max-w-520 tw:h-26 tw:font-data tw:text-[12px]" placeholder="если нужны, через запятую" spellcheck="false" autocomplete="off" />
    </label>
    <!-- (told apart by their places: a removed one takes its editor with it — the count is in the key) -->
    <div v-for="(m, i) in socket.messages" :key="`${req.id}-${socket.messages.length}-${i}`" class="tw:flex tw:items-start tw:gap-6 tw:min-w-0">
      <CodeArea v-model="m.text" class="tw:flex-1" :lang="langOf(m.text)" placeholder="Текст или JSON · {{переменная}}" :extensions="EXTENSIONS" :min-height="28" />
      <label class="tw:flex-none tw:inline-flex tw:items-center tw:gap-5 tw:h-28 tw:text-muted tw:text-[12px]" title="Отправить само, как только соединение откроется"><input v-model="m.auto" type="checkbox" />сразу</label>
      <button :class="ICON_BTN" :disabled="!live || !m.text.trim()" :title="live ? 'Отправить' : 'Отправить — когда соединение открыто'" @click="send(m.text)"><Icon name="send" :size="14" /></button>
      <button :class="ICON_BTN" title="Убрать" @click="socket.messages.splice(i, 1)"><Icon name="trash" :size="13" /></button>
    </div>
    <div class="tw:flex tw:items-center tw:gap-10">
      <button :class="GHOST_BTN" @click="add"><Icon name="plus" :size="12" />Сообщение</button>
      <span v-if="error" class="tw:min-w-0 tw:truncate tw:text-down-fg tw:text-[12px]" :title="error">{{ error }}</span>
    </div>
    <p :class="HINT">«Сразу» — уходит само при подключении, по порядку. Остальные отправляются кнопкой, пока соединение открыто; писать можно и под лентой ответа.</p>
  </div>
</template>
