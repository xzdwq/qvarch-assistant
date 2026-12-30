<script setup lang="ts">
/** Settings · the look (its simple settings — settings.ts beside it) and the menu (the bar and «Инструменты» — MenuPlaces). */
import { DEFAULT_THEME } from '@shared/theme'
import SettingField from '../../SettingField.vue'
import { useSettingsContext } from '../../settingsContext'
import { settingsOf } from '../../settingFields'
import MenuPlaces from './MenuPlaces.vue'

const { apply } = useSettingsContext()
</script>

<template>
    <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
      <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Оформление</h3>
      <p class="muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Применяется сразу во всех окнах.</p>
      <div class="look tw:flex tw:flex-col tw:gap-14 tw:max-w-640">
        <SettingField v-for="s in settingsOf('look')" :key="s.id" :field="s" />
        <div class="tprev tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:overflow-hidden">
          <div class="tp-head tw:flex tw:items-center tw:justify-between tw:py-7 tw:px-12 tw:border-b tw:border-b-border tw:[box-shadow:inset_0_2px_0_var(--accent-edge)] tw:font-data tw:text-[10.5px] tw:tracking-[0.08em] tw:text-text-2"><span>ПРИМЕР ПАНЕЛИ</span><i class="tp-led tw:w-7 tw:h-7 tw:rounded-[50%] tw:bg-up"></i></div>
          <div class="tp-body tw:flex tw:items-center tw:gap-14 tw:p-12">
            <span class="tp-num tw:font-data tw:text-[22px] tw:font-semibold tw:text-text-hi">7ч 42м</span>
            <span class="tp-up tw:font-data tw:text-up-fg">+12%</span>
            <span class="tp-chip tw:py-2 tw:px-8 tw:rounded-r2 tw:bg-accent-soft tw:text-accent-fg tw:font-data tw:text-[12px]">ABC-42</span>
            <button class="primary tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2 tw:ml-auto tw:hover:enabled:bg-accent-hi tw:[&&]:hover:enabled:border-accent-hi">Действие</button>
          </div>
        </div>
        <div><button class="tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2" @click="apply({ ui: { theme: { ...DEFAULT_THEME } } })">Сбросить оформление</button></div>
      </div>

      <MenuPlaces />
    </section>
</template>

<style scoped src="./LookSection.css"></style>
