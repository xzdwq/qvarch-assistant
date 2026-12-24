<script setup lang="ts">
/** A loop's limits behind the gear in its head: passes at once, passes at most, the pause between them. */
import { ref } from 'vue'
import { LOOP_MAX, LOOP_PARALLEL_LIMIT, parsePause, pauseText } from '@nb/domain/loop'
import type { LoopSetting } from '../../ui/blockSettings'

const props = defineProps<{ setting: LoopSetting }>()
const num = (v: string, lo: number, hi: number, def: number) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || def))
const pause = ref(pauseText(props.setting.info.pause))
/** The pause typed («5», «2-8»; empty or not one — none), shown as it was understood. */
function setPause(): void {
  const p = parsePause(pause.value)
  props.setting.set({ pause: p })
  pause.value = pauseText(p)
}
const ROW = 'tw:flex tw:items-center tw:justify-between tw:gap-10 tw:text-text-2'
const FIELD = 'tw:w-80 tw:h-24 tw:py-0 tw:px-6 tw:border tw:border-line-field tw:rounded-[4px] tw:bg-field tw:text-text tw:[font:inherit]'
const leave = (e: KeyboardEvent) => (e.target as HTMLInputElement).blur()
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6">
    <label :class="ROW" :title="setting.serial ? 'В цикле есть сценарий Playwright — проходы идут по одному' : `Сколько проходов одновременно (до ${LOOP_PARALLEL_LIMIT}). Работает, когда заголовок не ждёт каждый проход: await Promise.all(items.map((x) => body({ x })))`"
      >Параллельно<input :class="FIELD" type="number" min="1" :max="LOOP_PARALLEL_LIMIT" :value="setting.info.parallel" :disabled="setting.serial" @change="setting.set({ parallel: num(($event.target as HTMLInputElement).value, 1, LOOP_PARALLEL_LIMIT, 1) })" @keydown.enter.prevent="leave"
    /></label>
    <label :class="ROW" title="Больше проходов — цикл останавливается: защита от бесконечного while"
      >Проходов не больше<input :class="FIELD" type="number" min="1" :value="setting.info.max" @change="setting.set({ max: num(($event.target as HTMLInputElement).value, 1, 100000, LOOP_MAX) })" @keydown.enter.prevent="leave"
    /></label>
    <label :class="ROW" title="Пауза между проходами, секунды: 5 — ровно 5; 2-8 — случайно от 2 до 8 каждый раз (дробные — 0.5-1.5). Пусто — без паузы. Параллельные проходы стартуют с этой паузой друг за другом"
      >Пауза, секунд<input v-model="pause" :class="FIELD" placeholder="5 или 2-8" spellcheck="false" @change="setPause" @keydown.enter.prevent="leave"
    /></label>
  </div>
</template>
