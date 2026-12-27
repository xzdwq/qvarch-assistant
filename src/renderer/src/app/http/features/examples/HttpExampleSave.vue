<script setup lang="ts">
/** The answer shown kept as an example (named there and then on its tab). */
import type { HttpRequest } from '@shared/http'
import { addExample, exampleOf } from '@shared/httpExamples'
import Icon from '../../../../components/Icon.vue'
import { ICON_BTN } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'

const props = defineProps<{ req: HttpRequest }>()
const { runner, tab } = useHttpView()
function save(): void {
  const answer = runner.result.value?.response
  if (!answer) return
  try {
    addExample(props.req, exampleOf(answer, ''))
    tab.value = 'examples'
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e))
  }
}
</script>

<template>
  <button v-if="runner.result.value?.response" :class="ICON_BTN" title="Сохранить ответ примером: с ним можно сравнить следующие" @click="save"><Icon name="star" :size="14" /></button>
</template>
