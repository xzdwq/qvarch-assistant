<script setup lang="ts">
/** Settings · the safe: how soon a document nobody works in is locked; the key file for another computer. */
import { ref } from 'vue'
import { remoteError } from '@shared/remoteError'
import { loadSafe } from '@nb/workspace/safeDocs'
import Icon from '../../../../components/Icon.vue'
import SettingField from '../../SettingField.vue'
import { settingsOf } from '../../settingFields'

const said = ref<{ text: string; bad?: boolean }>()
async function attempt(work: () => Promise<string | undefined>): Promise<void> {
  try {
    const text = await work()
    said.value = text ? { text } : undefined
  } catch (e) {
    said.value = { text: remoteError(e), bad: true }
  }
}
const exportKey = () =>
  attempt(async () => {
    const file = await window.qa.safeExportKey()
    return file && `Файл-ключ сохранён: ${file}`
  })
const importKey = () =>
  attempt(async () => {
    if ((await window.qa.safeImportKey()) === undefined) return undefined
    await loadSafe()
    return 'Файл-ключ загружен'
  })
</script>

<template>
  <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
    <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Сейф</h3>
    <SettingField v-for="s in settingsOf('safe')" :key="s.id" :field="s" place="column" class="tw:w-220" />
    <p class="tw:mt-14 tw:mb-8 tw:max-w-620 tw:text-text-2 tw:text-[12.5px]">Документы открываются только в вашей учётной записи Windows на этом ПК. Чтобы открыть их на другом ПК или после переустановки Windows, понадобится файл-ключ. Храните его отдельно от документов: с ним 4 цифры ПИН можно подобрать.</p>
    <div class="tw:flex tw:items-center tw:gap-8">
      <button class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28" @click="exportKey"><Icon name="download" :size="13" />Сохранить файл-ключ</button>
      <button class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28" @click="importKey"><Icon name="upload" :size="13" />Загрузить файл-ключ</button>
    </div>
    <p v-if="said" class="tw:mt-8 tw:mb-0 tw:text-[12px] tw:wrap-anywhere" :class="said.bad ? 'tw:text-down-fg' : 'tw:text-up-fg'">{{ said.text }}</p>
  </section>
</template>
