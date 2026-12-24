<script setup lang="ts">
/** How a session signs in (its password, a key file with its passphrase, an agent's keys) and through which other one. */
import { computed } from 'vue'
import { addressOf } from '@shared/ssh/sessions'
import { SSH_AUTH_INFO, SSH_AUTHS } from '@shared/ssh/signIn'
import { viaChoices } from '@shared/ssh/viaChain'
import MenuButton, { type MenuItem } from '../../components/MenuButton.vue'
import { useSshSessions } from '../../lib/ssh'
import type { SessionDraft } from './useSessionEditor'

const draft = defineModel<SessionDraft>({ required: true })
const sessions = useSshSessions()
/** The kept passphrase is of the key kept with it: another file chosen — it goes. */
const phraseKept = computed(() => draft.value.hasPassphrase && sessions.value.find((s) => s.id === draft.value.id)?.keyFile === draft.value.keyFile.trim())
const auths = SSH_AUTHS.map((a) => ({ label: SSH_AUTH_INFO[a].label, title: SSH_AUTH_INFO[a].hint, run: () => (draft.value.auth = a) }))
const setVia = (id: string) => void (draft.value.via = id)
/** The sessions it may go through (none that goes through it already). */
const ways = computed<MenuItem[]>(() => [
  { label: 'Напрямую', run: () => setVia('') },
  ...viaChoices(sessions.value, draft.value.id).map((s, i) => ({ label: s.name, title: addressOf(s), separated: !i, run: () => setVia(s.id) })),
])
const viaName = computed(() => (draft.value.via ? (sessions.value.find((s) => s.id === draft.value.via)?.name ?? 'сессии больше нет') : 'Напрямую'))

async function pickKey(): Promise<void> {
  const path = await window.qa.ssh('pickKeyFile')
  if (path) draft.value.keyFile = path
}
</script>

<template>
  <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap">
    <span class="tw:flex-none">Вход</span>
    <MenuButton :label="SSH_AUTH_INFO[draft.auth].label" :title="SSH_AUTH_INFO[draft.auth].hint" :items="auths" />
    <span class="tw:flex-none tw:ml-8">Подключаться через</span>
    <MenuButton :label="viaName" title="Соединение пойдёт с сервера другой сессии; напрямую — с этого компьютера" :items="ways" btn-class="tw:shrink tw:min-w-0 tw:overflow-hidden" />
  </div>
  <label v-if="draft.auth === 'password'" class="tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px]">
    Пароль
    <input v-model="draft.password" type="password" autocomplete="new-password" :placeholder="draft.hasPassword && !draft.forget ? 'сохранён — введите, чтобы заменить' : 'не сохранён — спросим при подключении'" :disabled="draft.forget" />
  </label>
  <template v-if="draft.auth === 'key'">
    <div class="tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px]">
      Файл ключа
      <div class="tw:flex tw:gap-6 tw:min-w-0">
        <input v-model="draft.keyFile" class="tw:flex-1 tw:min-w-0 tw:font-data" spellcheck="false" placeholder="~/.ssh/id_ed25519" title="Закрытый ключ (OpenSSH, PEM). Хранится только путь, сам ключ остаётся в своём файле" />
        <button type="button" class="tw:flex-none" @click="pickKey">Выбрать…</button>
      </div>
    </div>
    <label class="tw:flex tw:flex-col tw:gap-5 tw:text-text-2 tw:text-[12px]">
      Парольная фраза ключа
      <input v-model="draft.passphrase" type="password" autocomplete="new-password" :placeholder="phraseKept && !draft.forgetPhrase ? 'сохранена — введите, чтобы заменить' : 'если ключ защищён — спросим при подключении'" :disabled="draft.forgetPhrase" />
    </label>
    <label v-if="phraseKept" class="tw:flex tw:items-center tw:gap-8 tw:text-text-2 tw:text-[12.5px]"><input v-model="draft.forgetPhrase" type="checkbox" />Забыть сохранённую фразу</label>
  </template>
  <p v-if="draft.auth === 'agent'" class="tw:m-0 tw:text-muted tw:text-[12px]">{{ SSH_AUTH_INFO.agent.hint }}</p>
  <label v-if="draft.hasPassword" class="tw:flex tw:items-center tw:gap-8 tw:text-text-2 tw:text-[12.5px]"><input v-model="draft.forget" type="checkbox" />Забыть сохранённый пароль</label>
</template>
