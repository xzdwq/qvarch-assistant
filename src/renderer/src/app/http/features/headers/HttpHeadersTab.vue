<script setup lang="ts">
/** The headers of a request or a folder, under them — the ones its folders add. */
import { computed } from 'vue'
import type { HttpFolder, HttpKV } from '@shared/http'
import { inheritedHeaders } from '@shared/httpInherit'
import KvEditor from '../../../../components/KvEditor.vue'
import { useHttpView } from '../../httpViewContext'

const props = defineProps<{ rows: HttpKV[]; folders: HttpFolder[] }>()
const { sel } = useHttpView().collection
const taken = computed(() => inheritedHeaders(props.rows, props.folders))
</script>

<template>
  <KvEditor :rows="rows" key-hint="заголовок (Content-Type, X-…)" />
  <div v-if="taken.length" class="tw:mt-10">
    <div class="cap tw:mb-4">Из папок</div>
    <div v-for="(h, i) in taken" :key="i" class="tw:flex tw:items-center tw:gap-10 tw:h-24 tw:px-8 tw:text-muted tw:font-data tw:text-[12px] tw:whitespace-nowrap">
      <span class="tw:flex-none tw:max-w-[40%] tw:truncate">{{ h.key }}</span><span class="tw:flex-1 tw:min-w-0 tw:truncate" :title="h.value">{{ h.value }}</span>
      <button class="tw:flex-none tw:max-w-[30%] tw:truncate tw:p-0 tw:border-0 tw:bg-transparent tw:text-info-fg tw:text-[12px] tw:font-ui" title="Открыть папку" @click="sel = h.from.id">{{ h.from.name }}</button>
    </div>
  </div>
</template>
