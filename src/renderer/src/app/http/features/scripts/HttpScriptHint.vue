<script setup lang="ts">
/** What a script has at hand, in a line or two. */
import { CODE, HINT } from '../../httpLook'

defineProps<{ stage: 'pre' | 'post' }>()
/** «{{имя}}» as text (a mustache inside a mustache would close it). */
const VAR = '{{имя}}'
const AT_HAND = {
  pre: ['req'],
  post: ['res.json()', 'res.body', 'res.status', "res.header('имя')", 'res.time'],
}
const ALWAYS = ["await qa.run('Имя запроса')", 'await qa.send({ url, method, body })', 'await qa.wait(мс)', 'pm.*']
</script>

<template>
  <p :class="HINT"><code :class="CODE">qa.set('имя', значение)</code> — переменная для <code :class="CODE">{{ VAR }}</code>, <code :class="CODE">qa.get('имя')</code>, <code :class="CODE">qa.log(…)</code><template v-for="c in AT_HAND[stage]" :key="c">, <code :class="CODE">{{ c }}</code></template></p>
  <p :class="HINT">Другие запросы: <template v-for="(c, i) in ALWAYS" :key="c">{{ i ? ', ' : '' }}<code :class="CODE">{{ c }}</code></template> — подробнее в «Инструкции».</p>
</template>
