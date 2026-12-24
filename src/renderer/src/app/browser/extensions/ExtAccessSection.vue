<script setup lang="ts">
import { appAreas } from '@shared/extensions/appAreas'
import type { BrowserExtension } from '@shared/extensions/model'
import Icon from '../../../components/Icon.vue'
import { EXT_UI } from './extUi'

/** What of the app an extension's background may use (`ext.app.<area>`): each area switched on by the person. */
defineProps<{ draft: BrowserExtension }>()
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-8">
    <p :class="EXT_UI.empty">Что расширению разрешено делать в приложении. Работает из кода фона, после сохранения.</p>
    <label v-for="a in appAreas" :key="a.id" class="tw:flex tw:items-start tw:gap-8 tw:text-text tw:text-[12px]">
      <input v-model="draft.access" type="checkbox" class="tw:flex-none tw:mt-2" :value="a.id" />
      <Icon :name="a.icon" :size="13" class="tw:flex-none tw:mt-2 tw:text-muted" />
      <span class="tw:min-w-0">
        <b class="tw:block tw:font-semibold tw:truncate">{{ a.title }}</b>
        <span class="tw:text-muted tw:text-[11.5px] tw:leading-[1.4]">{{ a.about }}</span>
      </span>
    </label>
  </div>
</template>
