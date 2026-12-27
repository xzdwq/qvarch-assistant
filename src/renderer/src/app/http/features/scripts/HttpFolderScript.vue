<script setup lang="ts">
/** A folder's script: runs around every request in it. */
import type { HttpFolder } from '@shared/http'
import { varHints } from '@shared/httpEnv'
import CodeArea from '../../../../components/CodeArea.vue'
import { varCompletion } from '../../../../lib/httpVarCompletion'
import { HINT } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'
import HttpScriptHint from './HttpScriptHint.vue'

defineProps<{ folder: HttpFolder; stage: 'pre' | 'post' }>()
const { doc } = useHttpView().collection
const SAYS = {
  pre: 'Выполняется перед каждым запросом папки: сначала скрипты внешних папок, потом вложенных, потом самого запроса.',
  post: 'Выполняется над ответом каждого запроса папки, до его собственной обработки. Во вкладке «Результат» — то, что вернул скрипт запроса.',
}
</script>

<template>
  <CodeArea :model-value="folder[stage] ?? ''" lang="js" :min-height="170" :extensions="[varCompletion(() => varHints(doc))]" @update:model-value="(v: string) => (folder[stage] = v)" />
  <p :class="HINT">{{ SAYS[stage] }}</p>
  <HttpScriptHint :stage="stage" />
</template>
