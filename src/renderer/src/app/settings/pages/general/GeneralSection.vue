<script setup lang="ts">
/** Settings · general: its simple settings (settings.ts beside it, applied at once); the app's environment (proxy) — kept with «Сохранить». */
import { ENV_MAX } from '@shared/agent/profiles'
import SettingField from '../../SettingField.vue'
import { useSettingsContext } from '../../settingsContext'
import { settingsOf } from '../../settingFields'

const { f } = useSettingsContext()
</script>

<template>
    <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
      <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Общее</h3>
      <p class="tw:mt-0 tw:mb-8 tw:text-[12px] tw:text-muted">Переключатели и числа применяются сразу; переменные окружения и график — кнопкой «Сохранить».</p>
      <div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] tw:gap-x-12">
        <SettingField v-for="s in settingsOf('general', 'numbers')" :key="s.id" :field="s" place="column" />
      </div>
      <div class="tw:max-w-420">
        <SettingField v-for="s in settingsOf('general', 'flags')" :key="s.id" :field="s" place="column" />
      </div>
      <div class="tw:mt-10 tw:text-[12px] tw:text-muted" title="Журнал дня (30 дней, только на этом ПК): по нему ИИ заполняет плашки занятости. Пишутся только названия — без текста заметок и вывода команд">
        Журнал дня для ИИ
        <div class="tw:max-w-420">
          <SettingField v-for="s in settingsOf('general', 'log')" :key="s.id" :field="s" place="column" />
        </div>
      </div>
      <label class="tw:flex tw:flex-col tw:gap-4 tw:mt-14 tw:text-[12px] tw:text-muted" title="Применяются сразу после сохранения: прокси — к браузеру, браузерам заметок, окнам и запросам приложения; все переменные — к программам, запущенным после (терминал, Claude Code, сценарии)">
        Переменные окружения приложения (по строке «ИМЯ=значение»): прокси и любые другие
        <textarea v-model="f.env" rows="4" :maxlength="ENV_MAX" spellcheck="false" class="tw:font-data" placeholder="HTTP_PROXY=http://proxy.local:3128&#10;HTTPS_PROXY=http://proxy.local:3128&#10;NO_PROXY=localhost,127.0.0.1,.corp.local" />
      </label>
    </section>
</template>
