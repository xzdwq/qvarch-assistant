<script setup lang="ts">
/** The script over the answer (its `return` is shown as the result). */
import type { HttpRequest } from '@shared/http'
import CodeArea from '../../../../components/CodeArea.vue'
import { CODE, HINT } from '../../httpLook'
import HttpScriptHint from './HttpScriptHint.vue'
import { useHttpView } from '../../httpViewContext'
import { varHints } from '@shared/httpEnv'
import { varCompletion } from '../../../../lib/httpVarCompletion'

defineProps<{ req: HttpRequest }>()
const { doc } = useHttpView().collection
</script>

<template>
        <div class="post tw:flex tw:flex-col tw:gap-8">
          <CodeArea :key="`${req.id}-post`" v-model="req.post" lang="js" :extensions="[varCompletion(() => varHints(doc))]" :min-height="170" />
          <HttpScriptHint stage="post" />
          <p :class="HINT">Что вернёт <code :class="CODE">return</code> — покажется во вкладке «Результат»: <code :class="CODE">return res.json().items.filter(x =&gt; x.price &gt; 10).length</code></p>
        </div>
</template>
