<script setup lang="ts">
/** Settings · the chat: how a message is sent, notifications (settings.ts beside it); applied at once. */
import SettingField from '../../SettingField.vue'
import { settingsOf } from '../../settingFields'
</script>

<template>
  <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
    <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Чат</h3>
    <div class="tw:max-w-420">
      <SettingField v-for="s in settingsOf('server')" :key="s.id" :field="s" place="column" />
    </div>
  </section>
</template>
