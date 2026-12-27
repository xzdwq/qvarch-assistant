<script setup lang="ts">
/** Over an answer: the errors it names, in whose name the request went, the way to sign in when no one is. */
import Icon from '../../../../components/Icon.vue'
import { openUrl } from '../../../../lib/links'
import { GHOST_BTN } from '../../httpLook'

defineProps<{ errors: readonly string[]; session?: { host: string; who?: string }; signIn?: string; busy?: boolean }>()
/** Sent as a stranger: the browser's sign-in is not asked for by this request any more. */
const emit = defineEmits<{ withoutLogin: [] }>()
</script>

<template>
  <span class="tw:flex-none tw:inline-flex tw:items-center tw:gap-6 tw:whitespace-nowrap">
    <span v-if="errors.length" class="gqlerr tw:text-down-fg tw:text-[11.5px]" :title="errors.join('\n')">ошибок: {{ errors.length }}</span>
    <span v-if="session" class="gqlwho tw:inline-flex tw:items-center tw:gap-4 tw:max-w-180 tw:text-muted tw:text-[11.5px]" :title="`Вход взят из встроенного браузера: ${session.host}${session.who ? `, ${session.who}` : ''}`"><Icon name="globe" :size="12" /><span class="tw:truncate">{{ session.who || session.host }}</span></span>
    <template v-if="signIn">
      <button :class="GHOST_BTN" title="Открыть сайт во встроенном браузере" @click="openUrl(signIn, true)">Войти</button>
      <button :class="GHOST_BTN" :disabled="busy" title="Больше не брать вход из браузера для этого запроса и отправить" @click="emit('withoutLogin')">Без входа</button>
    </template>
  </span>
</template>
