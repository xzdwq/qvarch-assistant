<script setup lang="ts">
/** Settings · the browser · the domains given the Windows sign-in (NTLM / Negotiate) by themselves; applied at once. */
import { computed, ref } from 'vue'
import type { BrowserSettings } from '@shared/browser'
import { parseSignInDomains } from '@shared/browser/signInDomains'

const props = defineProps<{ settings: BrowserSettings }>()
const emit = defineEmits<{ patch: [patch: Partial<BrowserSettings>] }>()

/** The list being typed (saved by Enter or when the field is left). */
const draft = ref<string>()
const shown = computed(() => draft.value ?? props.settings.signInDomains)
const bad = computed(() => parseSignInDomains(shown.value).bad)
function save(): void {
  if (draft.value !== undefined && draft.value !== props.settings.signInDomains) emit('patch', { signInDomains: draft.value })
  draft.value = undefined
}
</script>

<template>
  <div>
    <label class="tw:flex tw:flex-col tw:gap-4 tw:max-w-420 tw:mt-10 tw:text-[12px] tw:text-muted">
      Автоматический вход Windows — домены
      <input :value="shown" spellcheck="false" placeholder="*.company.ru, portal.company.ru" @input="draft = ($event.target as HTMLInputElement).value" @change="save" />
    </label>
    <p v-if="bad.length" class="small tw:mt-4 tw:mb-0 tw:text-[12px] tw:text-down-fg">Не домены (пропускаются): {{ bad.join(' ') }}</p>
    <p class="muted small tw:mt-4 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Этим сайтам браузер сам отдаёт вход вашей учётной записи Windows. «*.company.ru» — все поддомены, «company.ru» — только сам адрес; через запятую. Пусто — никому: сайт спросит логин и пароль.</p>
  </div>
</template>
