<script setup lang="ts">
/**
 * An SSH password (or a key's passphrase — the reason says which) asked in the block whose run needs it:
 * typed here, kept or not; «Отмена» or the run's «Стоп» end the run. Never a dialog elsewhere — the block is where
 * the person looks.
 */
import { ref, watch } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import type { BlockPasswordAsk } from '@nb/engine/sshPasswordAsks'

const props = defineProps<{ ask: BlockPasswordAsk }>()
const password = ref('')
const save = ref(true)
const shown = ref(false)
const input = ref<HTMLInputElement>()
// a new question (the last password did not fit): the field anew, ready to type
watch(
  () => props.ask,
  () => {
    password.value = ''
    setTimeout(() => input.value?.focus())
  },
  { immediate: true },
)
const send = () => password.value && props.ask.answer({ password: password.value, save: save.value })
</script>

<template>
  <form class="tw:flex tw:flex-col tw:gap-4 tw:min-w-0 tw:p-6 tw:rounded-[6px] tw:bg-accent/12 tw:outline-1 tw:outline-accent/60" @submit.prevent="send" @keydown.esc.stop="ask.answer()">
    <span class="tw:min-w-0 tw:truncate tw:text-accent-fg tw:text-[11.5px]" :title="ask.reason">{{ ask.reason }}</span>
    <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0">
      <Icon name="lock" :size="13" class="tw:flex-none tw:text-accent-fg" />
      <input ref="input" v-model="password" class="tw:flex-1 tw:min-w-0 tw:h-24 tw:font-data tw:text-[12px]" :type="shown ? 'text' : 'password'" autocomplete="off" spellcheck="false" placeholder="Пароль или фраза ключа; Enter — подключиться" title="Пароль уходит только на свой сервер, фраза ключа — никуда" />
      <button type="button" class="tw:inline-flex tw:flex-none tw:p-3 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" :title="shown ? 'Скрыть пароль' : 'Показать пароль'" @mousedown.prevent @click="shown = !shown"><Icon :name="shown ? 'eyeOff' : 'eye'" :size="13" /></button>
      <label class="tw:inline-flex tw:flex-none tw:items-center tw:gap-4 tw:text-text-2 tw:text-[11.5px] tw:whitespace-nowrap" title="Шифрует Windows для вашей учётной записи"><input v-model="save" type="checkbox" />Сохранить</label>
      <button type="submit" class="primary tw:flex-none tw:h-24" :disabled="!password">Подключиться</button>
      <button type="button" class="tw:flex-none tw:h-24" @click="ask.answer()">Отмена</button>
    </div>
  </form>
</template>
