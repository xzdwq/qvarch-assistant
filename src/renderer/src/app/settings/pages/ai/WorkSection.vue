<script setup lang="ts">
/** Settings · the AIs' work in the chats (settings.ts beside it): what is shown of it, whether the models reason. A chat may set its own (its menu); applied at once. */
import SettingField from '../../SettingField.vue'
import { settingsOf } from '../../settingFields'
</script>

<template>
  <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
    <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Ход работы ИИ</h3>
    <div class="tw:flex tw:flex-col tw:gap-6 tw:text-[12px] tw:text-muted">
      <SettingField v-for="s in settingsOf('ai')" :key="s.id" :field="s" />
      <p class="tw:m-0">
        Показ токенов не тратит. «Включены» просит модель рассуждать и присылать текст рассуждений: если сама она этого не делает, ответы станут дороже. Некоторые модели рассуждают всегда и выключить это не дают.
        Рассуждения видны только вам. Свой выбор можно сделать в настройках чата, а JSON запроса — в профиле ИИ.
      </p>
    </div>
  </section>
</template>
