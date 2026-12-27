<script setup lang="ts">
/** A failed step tried again: how many times, how long between them, after what. */
import { computed, ref } from 'vue'
import { CHAIN_LIMITS, DEFAULT_RETRY_ON, type HttpChainRun } from '@shared/httpChainPlan'
import Icon from '../../../../components/Icon.vue'
import Popover from '../../../../components/Popover.vue'
import StopOnPicker from '../../../../components/StopOnPicker.vue'
import { GHOST_BTN, HINT } from '../../httpLook'

const props = defineProps<{ run: HttpChainRun }>()
const emit = defineEmits<{ set: [o: Partial<HttpChainRun>] }>()
const open = ref(false)
const btn = ref<HTMLElement>()
const times = computed(() => props.run.retries ?? 0)
const numberOf = (e: Event, max: number) => Math.max(0, Math.min(max, Math.round(Number((e.target as HTMLInputElement).value)) || 0))
const ROW = 'tw:flex tw:items-center tw:justify-between tw:gap-10 tw:text-text-2'
</script>

<template>
  <span ref="btn" class="tw:flex-none tw:inline-flex"><button :class="[GHOST_BTN, 'tw:[&&]:h-30 tw:[&.on]:border-accent', { on: open }]" title="Повторять упавший шаг" @click="open = !open"><Icon name="repeat" :size="13" />Повторы: <b class="tw:text-text-hi tw:font-semibold">{{ times ? `${times} через ${run.retryWait ?? 0} с` : 'нет' }}</b></button></span>
  <Popover v-model:open="open" :anchor="btn" :width="310" align-left :chrome="0" class="tw:flex tw:flex-col tw:gap-10 tw:p-12 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <label :class="ROW">Повторять упавший шаг, раз<input class="tw:w-80 tw:h-26 tw:font-data" type="number" min="0" :max="CHAIN_LIMITS.retries" :value="times" @change="emit('set', { retries: numberOf($event, CHAIN_LIMITS.retries) })" /></label>
    <label :class="ROW">Пауза между повторами, с<input class="tw:w-80 tw:h-26 tw:font-data" type="number" min="0" :max="CHAIN_LIMITS.waitSec" :value="run.retryWait ?? 0" @change="emit('set', { retryWait: numberOf($event, CHAIN_LIMITS.waitSec) })" /></label>
    <StopOnPicker label="Повторять на" title="После чего повторять" never="Не повторять ни на чём" :model-value="run.retryOn ?? DEFAULT_RETRY_ON" @update:model-value="(v) => emit('set', { retryOn: v })" />
    <p :class="HINT" class="tw:[&&]:m-0">С отмеченной проверкой так ждут готовности: шаг повторяется, пока проверка не пройдёт. Повтор POST может создать запись дважды.</p>
  </Popover>
</template>
