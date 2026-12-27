<script setup lang="ts">
/** Opens what is common to all requests. */
import Icon from '../../../../components/Icon.vue'
import { ICON_BTN } from '../../httpLook'
import { useHttpView } from '../../httpViewContext'

const open = useHttpView().side.drawerOpen('defaults')
</script>

<template>
  <button :class="[ICON_BTN, { on: open }]" title="Для всех запросов: User-Agent, заголовки, время ожидания" @click="open = !open"><Icon name="settings" :size="14" /></button>
</template>
