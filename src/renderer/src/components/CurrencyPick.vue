<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { searchCurrencies } from '@shared/notebook/currencies'

/** A currency's sign to pick: searched by its name, code, sign or country (Russian or English). */
const emit = defineEmits<{ pick: [sign: string] }>()
const q = ref('')
const list = computed(() => searchCurrencies(q.value))
const input = ref<HTMLInputElement>()
onMounted(() => input.value?.focus())
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Enter' && list.value[0]) {
    e.preventDefault()
    emit('pick', list.value[0].sign)
  }
}
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6 tw:w-300 tw:p-8 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
    <input ref="input" v-model="q" class="tw:h-30" spellcheck="false" placeholder="Поиск: рубль, USD, тенге, Япония…" @keydown="onKey" />
    <div class="tw:flex tw:flex-col tw:max-h-260 tw:overflow-y-auto">
      <button v-for="c in list" :key="c.code" type="button" class="tw:grid tw:grid-cols-[36px_1fr_auto] tw:items-center tw:gap-6 tw:h-28 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:text-[12.5px] tw:hover:bg-hover" :title="c.where" @click="emit('pick', c.sign)">
        <span class="tw:font-semibold tw:text-center">{{ c.sign }}</span>
        <span class="tw:truncate">{{ c.name }}</span>
        <span class="tw:text-muted tw:font-data tw:text-[11px]">{{ c.code }}</span>
      </button>
      <p v-if="!list.length" class="tw:m-8 tw:text-muted tw:text-[12.5px]">Не нашлось</p>
    </div>
    <div class="tw:text-muted tw:text-[11.5px]">Enter — первая найденная</div>
  </div>
</template>
