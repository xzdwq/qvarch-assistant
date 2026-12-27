<script setup lang="ts">
/** Over the answer: in whose name the request went, the errors the answer names, the way to sign in when no one is. */
import { computed } from 'vue'
import type { HttpRequest } from '@shared/http'
import { useHttpView } from '../../httpViewContext'
import LoginNote from './LoginNote.vue'

const props = defineProps<{ req: HttpRequest }>()
const { result, run, running } = useHttpView().runner
const errors = computed(() => result.value?.answerErrors ?? [])
function withoutLogin(): void {
  props.req.options = { ...props.req.options, cookies: false }
  void run()
}
</script>

<template>
  <LoginNote :errors="errors" :session="result?.session" :sign-in="result?.signIn" :busy="running" @without-login="withoutLogin" />
</template>
