<script setup lang="ts">
import Icon from '../../components/Icon.vue'
import HttpTree from './HttpTree.vue'
import HttpRequestPane from './HttpRequestPane.vue'
import HttpFolderPane from './HttpFolderPane.vue'
import { provideHttpView } from './httpViewContext'

/**
 * HTTP — a small Postman: requests in folders on the left; the open request — method, address, params, headers,
 * auth, the body (JSON / text / form), what runs before it (other requests + a script — e.g. a token into
 * {{token}}) and a script over the answer; the answer below. Everything is kept by itself.
 */
const { collection, side } = provideHttpView()
const { req, folder } = collection
const { sideW, sideHidden } = side
</script>

<template>
  <div class="hv tw:grid tw:grid-cols-[280px_minmax(0,1fr)] tw:h-full tw:min-h-0" :style="{ gridTemplateColumns: sideHidden ? 'minmax(0, 1fr)' : `${sideW}px minmax(0, 1fr)` }">
    <!-- the collection -->
    <HttpTree v-if="!sideHidden" />

    <!-- the request -->
    <HttpRequestPane v-if="req" :req="req" />
    <HttpFolderPane v-else-if="folder" :folder="folder" />
    <section v-else class="main empty tw:flex tw:flex-col tw:min-h-0 tw:min-w-0 tw:pt-10 tw:pr-14 tw:pb-12 tw:pl-14 tw:gap-8 tw:items-center tw:justify-center">
      <button v-if="sideHidden" class="sshow tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2 tw:hover:enabled:not-[.seg_button+&]:border-border-3" title="Показать панель запросов" @click="sideHidden = false"><Icon name="sidebar" :size="14" /></button>
      <p class="hint tw:mt-6 tw:mr-0 tw:mb-0 tw:ml-0 tw:text-muted tw:text-[12px]">Выберите запрос слева или создайте новый</p>
    </section>
  </div>
</template>
