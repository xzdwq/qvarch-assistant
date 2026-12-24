<script setup lang="ts">
import { SWITCH, SWITCH_ROW } from '../../switchClass'
/** Settings · the look (scheme, contrast, accent, rounding, digits font) and the menu (the bar and «Инструменты» — MenuPlaces). */
import { computed } from 'vue'
import { CONTRAST_LABELS, CONTRASTS, DEFAULT_THEME, SCHEME_LABELS, SCHEMES, type Theme } from '@shared/theme'
import Icon from '../../../../components/Icon.vue'
import { cssHex } from '../../../../lib/cssColor'
import MenuPlaces from './MenuPlaces.vue'
import { useSettingsContext } from '../../settingsContext'

const { ui, applyUi } = useSettingsContext()

// ---------- the look ----------
/** The offered accents: their colours are in theme.css; a picked one is kept as its concrete colour. */
const ACCENT_CHOICES = [
  { cssVar: '--accent-choice-orange', label: 'Оранжевый' },
  { cssVar: '--accent-choice-turquoise', label: 'Бирюзовый' },
  { cssVar: '--accent-choice-green', label: 'Зелёный' },
  { cssVar: '--accent-choice-blue', label: 'Синий' },
  { cssVar: '--accent-choice-violet', label: 'Фиолетовый' },
  { cssVar: '--accent-choice-amber', label: 'Янтарный' },
  { cssVar: '--accent-choice-pink', label: 'Розовый' },
] as const
const accents = ACCENT_CHOICES.map((a) => ({ ...a, color: cssHex(a.cssVar) ?? '' }))
const ownAccent = computed(() => !accents.some((a) => a.color === ui.theme.accent))
function setTheme(p: Partial<Theme>): void {
  Object.assign(ui.theme, p)
  void applyUi()
}

</script>

<template>
    <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
      <h3 class="tw:mt-0 tw:mr-0 tw:mb-8 tw:ml-0 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Оформление</h3>
      <p class="muted small tw:mt-0 tw:mr-0 tw:mb-12 tw:ml-0 tw:text-[12px]">Применяется сразу во всех окнах.</p>
      <div class="look tw:flex tw:flex-col tw:gap-14 tw:max-w-640">
        <div class="lrow tw:flex tw:items-center tw:gap-14 tw:min-h-30">
          <span class="ll tw:flex-none tw:w-170 tw:text-text-2">Тема</span>
          <span class="seg3 tw:inline-flex tw:border tw:border-border-2 tw:rounded-r2 tw:overflow-hidden"><button class="tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:py-5 tw:px-14 tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2 tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" v-for="s in SCHEMES" :key="s" :class="{ on: ui.theme.scheme === s }" @click="setTheme({ scheme: s })">{{ SCHEME_LABELS[s] }}</button></span>
        </div>
        <div class="lrow tw:flex tw:items-center tw:gap-14 tw:min-h-30">
          <span class="ll tw:flex-none tw:w-170 tw:text-text-2">Контраст</span>
          <span class="seg3 tw:inline-flex tw:border tw:border-border-2 tw:rounded-r2 tw:overflow-hidden"><button class="tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:py-5 tw:px-14 tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2 tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" v-for="c in CONTRASTS" :key="c" :class="{ on: ui.theme.contrast === c }" @click="setTheme({ contrast: c })">{{ CONTRAST_LABELS[c] }}</button></span>
        </div>
        <div class="lrow tw:flex tw:items-center tw:gap-14 tw:min-h-30">
          <span class="ll tw:flex-none tw:w-170 tw:text-text-2">Акцент</span>
          <span class="sws tw:inline-flex tw:gap-8 tw:items-center">
            <button v-for="a in accents" :key="a.cssVar" class="sw tw:[.seg3_button+&]:not-[&.on]:border-l tw:[.seg3_button+&]:not-[&.on]:border-l-border-2 tw:relative tw:w-24 tw:h-24 tw:p-0 tw:border-2 tw:border-transparent tw:rounded-r2 tw:[outline:1px_solid_var(--border-2)] tw:cursor-pointer tw:[&.on]:border-bg tw:[&.on]:[outline:2px_solid_var(--text-hi)] tw:hover:enabled:not-[.seg3_button+&]:not-[&.on]:border-border-3" :class="{ on: ui.theme.accent === a.color }" :style="{ background: `var(${a.cssVar})` }" :title="a.label" @click="setTheme({ accent: a.color })"></button>
            <label class="sw own tw:flex-col tw:gap-4 tw:text-[12px] tw:relative tw:w-24 tw:h-24 tw:p-0 tw:border-2 tw:border-transparent tw:rounded-r2 tw:[outline:1px_solid_var(--border-2)] tw:cursor-pointer tw:[&.on]:border-bg tw:[&.on]:[outline:2px_solid_var(--text-hi)] tw:inline-flex tw:items-center tw:justify-center tw:text-on-accent" :class="{ on: ownAccent }" title="Свой цвет" :style="{ background: ui.theme.accent }"><input class="tw:[.secret_&]:flex-1 tw:absolute tw:inset-0 tw:opacity-0 tw:cursor-pointer" type="color" :value="ui.theme.accent" @change="setTheme({ accent: ($event.target as HTMLInputElement).value })" /><Icon name="pencil" :size="11" /></label>
          </span>
        </div>
        <div class="lrow tw:flex tw:items-center tw:gap-14 tw:min-h-30">
          <span class="ll tw:flex-none tw:w-170 tw:text-text-2">Скругление панелей</span>
          <span class="orow tw:flex tw:items-center tw:gap-10"><input class="tw:flex-1 tw:[accent-color:var(--accent-edge)] tw:[.secret_&]:flex-1" v-model.number="ui.theme.radius" type="range" min="0" max="14" step="1" @change="applyUi" /><b class="tw:min-w-40 tw:tabular-nums tw:font-data">{{ ui.theme.radius }} px</b></span>
        </div>
        <div class="lrow tw:flex tw:items-center tw:gap-14 tw:min-h-30">
          <span class="ll tw:flex-none tw:w-170 tw:text-text-2">Цифры и время</span>
          <label :class="SWITCH_ROW"><input :class="SWITCH" v-model="ui.theme.mono" type="checkbox" @change="applyUi" /><span class="tw:-order-1">Моноширинным шрифтом</span></label>
        </div>
        <div class="tprev tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:overflow-hidden">
          <div class="tp-head tw:flex tw:items-center tw:justify-between tw:py-7 tw:px-12 tw:border-b tw:border-b-border tw:[box-shadow:inset_0_2px_0_var(--accent-edge)] tw:font-data tw:text-[10.5px] tw:tracking-[0.08em] tw:text-text-2"><span>ПРИМЕР ПАНЕЛИ</span><i class="tp-led tw:w-7 tw:h-7 tw:rounded-[50%] tw:bg-up"></i></div>
          <div class="tp-body tw:flex tw:items-center tw:gap-14 tw:p-12">
            <span class="tp-num tw:font-data tw:text-[22px] tw:font-semibold tw:text-text-hi">7ч 42м</span>
            <span class="tp-up tw:font-data tw:text-up-fg">+12%</span>
            <span class="tp-chip tw:py-2 tw:px-8 tw:rounded-r2 tw:bg-accent-soft tw:text-accent-fg tw:font-data tw:text-[12px]">ABC-42</span>
            <button class="primary tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2 tw:ml-auto tw:hover:enabled:bg-accent-hi tw:[&&]:hover:enabled:border-accent-hi">Действие</button>
          </div>
        </div>
        <div><button class="tw:[.seg3_button+&]:border-l tw:[.seg3_button+&]:border-l-border-2" @click="setTheme({ ...DEFAULT_THEME })">Сбросить оформление</button></div>
      </div>

      <MenuPlaces />
    </section>
</template>

<style scoped src="./LookSection.css"></style>
