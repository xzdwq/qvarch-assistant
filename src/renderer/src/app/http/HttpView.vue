<script setup lang="ts">
/**
 * HTTP — a small Postman: requests in folders on the left; the open request or folder; the answer below. What there is
 * to set, see and press is the features' (`features/<id>/`). Everything is kept by itself.
 */
import { computed, ref } from 'vue'
import Icon from '../../components/Icon.vue'
import HttpFolderPane from './HttpFolderPane.vue'
import { useHttpAsked } from './httpAsked'
import { partsOf } from './httpFeatureViews'
import { HINT, ICON_BTN } from './httpLook'
import HttpRequestPane from './HttpRequestPane.vue'
import HttpTree from './HttpTree.vue'
import { provideHttpView } from './httpViewContext'

const http = provideHttpView()
useHttpAsked(http)
const { collection, side } = http
const { req, folder } = collection
const { sideW, sideHidden, page } = side
const root = ref<HTMLElement>()
const PAGES = partsOf('page')
const OVER = partsOf('over')
const opened = computed(() => PAGES.find((p) => p.id === page.value))
</script>

<template>
  <div ref="root" class="hv tw:grid tw:grid-cols-[280px_minmax(0,1fr)] tw:h-full tw:min-h-0" :style="{ gridTemplateColumns: sideHidden ? 'minmax(0, 1fr)' : `${sideW}px minmax(0, 1fr)` }">
    <HttpTree v-if="!sideHidden" />

    <component :is="opened.view" v-if="opened" />
    <HttpRequestPane v-else-if="req" :req="req" />
    <HttpFolderPane v-else-if="folder" :folder="folder" />
    <section v-else class="main empty tw:flex tw:flex-col tw:min-h-0 tw:min-w-0 tw:pt-10 tw:pr-14 tw:pb-12 tw:pl-14 tw:gap-8 tw:items-center tw:justify-center">
      <button v-if="sideHidden" :class="ICON_BTN" title="Показать панель запросов" @click="sideHidden = false"><Icon name="sidebar" :size="14" /></button>
      <p :class="HINT">Выберите запрос слева или создайте новый</p>
    </section>
    <component :is="o.view" v-for="o in OVER" :key="o.id" :root="root" />
  </div>
</template>
