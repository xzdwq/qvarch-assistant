<script setup lang="ts">
/** A request block's environment (the gear's section): the one picked in the HTTP section, or one of its own. */
import { onMounted, ref } from 'vue'
import { envOf } from '@shared/httpEnv'
import { remoteError } from '@shared/remoteError'
import Icon from '@renderer/components/Icon.vue'
import { withHttpDoc } from '@renderer/lib/httpImport'
import type { HttpEnvSetting } from '../../ui/blockSettings'

const props = defineProps<{ setting: HttpEnvSetting }>()
const names = ref<string[]>([])
/** The one picked in the section now. */
const current = ref<string>()
const loaded = ref(false)
const error = ref('')
onMounted(async () => {
  try {
    await withHttpDoc((doc) => {
      names.value = [...new Set((doc.envs ?? []).map((e) => e.name))]
      current.value = envOf(doc)?.name
    }, false)
    loaded.value = true
  } catch (e) {
    error.value = remoteError(e)
  }
})
const ROW = 'tw:flex tw:items-center tw:gap-8 tw:w-full tw:h-26 tw:py-0 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12px] tw:text-left tw:whitespace-nowrap tw:overflow-hidden tw:hover:bg-hover tw:[&.on]:text-accent-fg'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:max-h-220 tw:overflow-y-auto">
    <button :class="[ROW, { on: !props.setting.name }]" @click="props.setting.set(undefined)">
      <Icon name="check" :size="12" :class="{ 'tw:invisible': props.setting.name }" /><span class="tw:truncate">Как в разделе HTTP{{ loaded ? ` (${current ?? 'не выбрано'})` : '' }}</span>
    </button>
    <button v-for="n in names" :key="n" :class="[ROW, { on: props.setting.name === n }]" @click="props.setting.set(n)">
      <Icon name="check" :size="12" :class="{ 'tw:invisible': props.setting.name !== n }" /><span class="tw:truncate">{{ n }}</span>
    </button>
  </div>
  <p v-if="error" class="tw:m-0 tw:text-down-fg tw:text-[12px]">{{ error }}</p>
  <p v-else-if="loaded && props.setting.name && !names.includes(props.setting.name)" class="tw:m-0 tw:text-warn-fg tw:text-[12px]">Окружения «{{ props.setting.name }}» нет в разделе HTTP — запрос не выполнится.</p>
  <p v-else-if="loaded && !names.length" class="tw:m-0 tw:text-muted tw:text-[12px]">Окружений нет — их создают в разделе HTTP.</p>
</template>
