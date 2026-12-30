<script setup lang="ts">
/** Settings · the interface: what the island shows, the timeline's behaviour, the window's scale (settings.ts beside it); the search's key. */
import { UI_PRESETS } from '@shared/settingsForm'
import { DEFAULT_SEARCH_HOTKEY } from '@shared/voice/hotkey'
import HotkeyField from '../../HotkeyField.vue'
import SettingField from '../../SettingField.vue'
import { useSettingsContext } from '../../settingsContext'
import { settingsOf } from '../../settingFields'
import { UI_GROUPS } from './settings'
import { applyUiPreset } from './uiPreset'

const { f, ui, applyUi } = useSettingsContext()
</script>

<template>
  <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
    <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Интерфейс</h3>
    <p class="muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Скрытое не теряется — только не показывается. Применяется сразу во всех окнах.</p>
    <div class="tw:flex tw:gap-8 tw:mb-14">
      <button v-for="p in UI_PRESETS" :key="p.id" class="tw:py-4 tw:px-12 tw:text-[12px]" :title="p.about" @click="applyUiPreset(p.id)">{{ p.title }}</button>
    </div>
    <div class="tw:grid tw:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] tw:gap-12">
      <div v-for="g in UI_GROUPS" :key="g.id" class="tw:flex tw:flex-col tw:gap-2 tw:py-10 tw:px-12 tw:rounded-[4px] tw:bg-panel-2">
        <h4 class="tw:mt-0 tw:mr-0 tw:mb-6 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">{{ g.title }}</h4>
        <SettingField v-for="s in settingsOf('ui', g.id)" :key="s.id" :field="s" place="column" />
      </div>
    </div>
    <div class="tw:flex tw:items-center tw:flex-wrap tw:gap-y-6 tw:gap-x-12 tw:mt-14 tw:text-[12px] tw:text-muted">
      Поиск по всему приложению — из любого места окна
      <HotkeyField v-model="ui.search.hotkey" :def="DEFAULT_SEARCH_HOTKEY" :taken="{ hotkey: f.dictationHotkey, by: 'диктовка' }" @update:model-value="applyUi" />
    </div>
    <p class="muted small hint tw:mt-14 tw:mr-0 tw:mb-0 tw:ml-0 tw:text-[12px]">Остров: Ctrl+Alt+Space — вызвать с клавиатуры; перемещается за иконку слева, позиция запоминается; булавка — не сворачивать; клик по шапке — сбросить выделение. Вернуть на место — меню справа в шапке или трей.</p>
  </section>
</template>
