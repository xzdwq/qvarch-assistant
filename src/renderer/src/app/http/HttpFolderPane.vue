<script setup lang="ts">
/** The open folder: its name and the tabs of its features (its run, what it gives every request in it). */
import type { HttpFolder } from '@shared/http'
import Icon from '../../components/Icon.vue'
import { FOLDER_TABS } from './httpFeatures'
import { FOLDER_TAB_VIEWS } from './httpFeatureViews'
import { ICON_BTN } from './httpLook'
import HttpTabs from './HttpTabs.vue'
import { useHttpView } from './httpViewContext'

defineProps<{ folder: HttpFolder }>()
const { side, folderTab } = useHttpView()
const { sideHidden } = side
</script>

<template>
  <section class="main fold tw:flex tw:flex-col tw:min-h-0 tw:min-w-0 tw:pt-10 tw:pr-14 tw:pb-12 tw:pl-14 tw:gap-8">
    <div class="line tw:flex tw:items-center tw:gap-8">
      <button v-if="sideHidden" :class="ICON_BTN" title="Показать панель запросов" @click="sideHidden = false"><Icon name="sidebar" :size="14" /></button>
      <Icon name="folderOpen" :size="16" class="fi tw:text-warn tw:[&&]:flex-none" />
      <input v-model="folder.name" class="rname tw:min-w-200 tw:max-w-520 tw:flex-1 tw:h-28 tw:py-0 tw:px-6 tw:border-transparent tw:bg-transparent tw:text-[14px] tw:font-semibold tw:text-text-hi tw:hover:border-border-2" spellcheck="false" title="Название папки" />
    </div>
    <HttpTabs v-model="folderTab" :node="folder" :tabs="FOLDER_TABS" :views="FOLDER_TAB_VIEWS" />
  </section>
</template>
