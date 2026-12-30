<script setup lang="ts">
/** Settings · the built-in browser: its simple settings (settings.ts beside it), the Windows sign-in, the User-Agent; applied at once. */
import { computed, ref } from 'vue'
import { UA_PRESETS } from '@shared/browser'
import { browserSettings as brSet, setBrowserSettings as brPatch } from '../../../../lib/browser'
import SettingField from '../../SettingField.vue'
import { settingsOf } from '../../settingFields'
import BrowserImport from './BrowserImport.vue'
import BrowserFlags from './BrowserFlags.vue'
import BrowserSignIn from './BrowserSignIn.vue'

const uaDefault = ref('')
/** The User-Agent being typed (one's own). */
const uaOwn = ref<string>()
void window.qa.browser('defaultUa').then((v) => (uaDefault.value = v))
/** The select's choice of one's own User-Agent (the presets are chosen by their index). */
const OWN_UA = 'own'
const uaPick = computed(() => {
  if (uaOwn.value !== undefined) return OWN_UA
  const i = UA_PRESETS.findIndex((p) => p.ua === brSet.value.ua)
  return i < 0 ? OWN_UA : String(i)
})
const ownUaPicked = computed(() => uaPick.value === OWN_UA)
const uaShown = computed(() => uaOwn.value ?? (brSet.value.ua || uaDefault.value))
function onUaPick(v: string): void {
  if (v === OWN_UA) {
    uaOwn.value = brSet.value.ua || uaDefault.value
    return
  }
  uaOwn.value = undefined
  void brPatch({ ua: UA_PRESETS[Number(v)]?.ua ?? '' })
}
function applyUa(): void {
  const v = (uaOwn.value ?? '').replace(/\s+/g, ' ').trim()
  // the built-in one typed back — it is the built-in one
  void brPatch({ ua: v === uaDefault.value ? '' : v })
  if (!v) uaOwn.value = undefined
}
</script>

<template>
    <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
      <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Браузер</h3>
      <SettingField v-for="s in settingsOf('browser', 'pages')" :key="s.id" :field="s" place="column" class="tw:[&>label]:max-w-420" />
      <BrowserSignIn :settings="brSet" @patch="brPatch" />
      <h3 class="mt tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2 tw:[&&]:mt-26">User-Agent</h3>
      <p class="muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Как браузер представляется сайтам. Действует сразу на все вкладки; уже открытые страницы увидят его после обновления (F5). У вкладки в режиме устройства — User-Agent этого устройства.</p>
      <div class="fields tw:grid tw:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] tw:gap-12">
        <label class="span2 tw:col-span-full tw:flex tw:flex-col tw:gap-4 tw:text-[12px] tw:text-muted">
          Вариант
          <select :value="uaPick" @change="onUaPick(($event.target as HTMLSelectElement).value)">
            <option v-for="(p, i) in UA_PRESETS" :key="i" :value="String(i)">{{ p.label }}</option>
            <option :value="OWN_UA">Свой…</option>
          </select>
        </label>
        <label class="span2 tw:col-span-full tw:flex tw:flex-col tw:gap-4 tw:text-[12px] tw:text-muted">
          Строка User-Agent
          <textarea
            class="uabox tw:[.prompt_&]:w-full tw:[.prompt_&]:box-border tw:[.prompt_&]:resize-y tw:[.prompt_&]:py-8 tw:[.prompt_&]:px-10 tw:[.prompt_&]:rounded-[4px] tw:[.prompt_&]:border tw:[.prompt_&]:border-border tw:[.prompt_&]:bg-field tw:[.prompt_&]:not-[&[readonly]]:text-text tw:[.prompt_&]:[font-style:inherit] tw:[.prompt_&]:[font-variant:inherit] tw:[.prompt_&]:[font-weight:inherit] tw:[.prompt_&]:[font-stretch:inherit] tw:[.prompt_&]:[font-family:inherit] tw:[&&]:[.prompt_&]:text-[12px] tw:[&&]:[.prompt_&]:leading-[1.45] tw:w-full tw:min-h-64 tw:resize-y tw:font-data tw:text-[12px] tw:leading-[1.5] tw:[&[readonly]]:text-text-2"
            :value="uaShown"
            rows="3"
            spellcheck="false"
            :readonly="!ownUaPicked"
            placeholder="Mozilla/5.0 …"
            @input="uaOwn = ($event.target as HTMLTextAreaElement).value"
            @change="applyUa"
            @keydown.enter.prevent="($event.target as HTMLTextAreaElement).blur()"
          ></textarea>
        </label>
      </div>
      <p v-if="ownUaPicked" class="muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Впишите строку и нажмите Enter (или щёлкните мимо). Пустая строка — встроенный User-Agent.</p>
      <BrowserFlags :settings="brSet" @patch="brPatch" />
      <BrowserImport />
    </section>
</template>
