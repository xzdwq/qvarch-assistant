<script setup lang="ts">
/** The answer's body: a picture shown, a text laid out (JSON), bytes that are neither — told, to be saved. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { HttpResponse } from '@shared/http'
import { answerMime, isImageAnswer } from '@shared/httpAnswer'
import { prettyJson } from '@shared/httpCollection'
import { remoteError } from '@shared/remoteError'
import CodeArea from '../../components/CodeArea.vue'
import { HINT } from './httpLook'

const props = defineProps<{ request: string; answer: HttpResponse }>()
const pretty = computed(() => prettyJson(props.answer.body))
const picture = ref('')
const error = ref('')
const drop = () => {
  if (picture.value) URL.revokeObjectURL(picture.value)
  picture.value = ''
}
watch(
  () => props.answer,
  async (a) => {
    drop()
    error.value = ''
    if (!isImageAnswer(a) || !a.raw || !a.size) return
    try {
      const bytes = await window.qa.httpBytes(props.request, a.raw)
      // (another answer is shown by now)
      if (a === props.answer) picture.value = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: answerMime(a) }))
    } catch (e) {
      if (a === props.answer) error.value = remoteError(e)
    }
  },
  { immediate: true },
)
onBeforeUnmount(drop)
</script>

<template>
  <img v-if="picture" :src="picture" class="tw:block tw:max-w-full tw:max-h-full tw:object-contain" alt="Ответ — картинка" @error="error = 'Картинка не читается'" />
  <p v-else-if="answer.binary || (isImageAnswer(answer) && error)" :class="HINT">{{ error || `Двоичные данные${answerMime(answer) ? ` · ${answerMime(answer)}` : ''} — сохраните их в файл кнопкой вверху` }}</p>
  <CodeArea v-else :key="`b${request}`" :model-value="pretty.text" :lang="pretty.json ? 'json' : 'text'" readonly :min-height="80" />
</template>
