<script setup lang="ts">
import { computed } from 'vue'
import type { PublicSettings } from '@shared/types'
import type { View } from '../../lib/views'
import { viewOf } from '../sectionViews'

/**
 * A section made where it is shown (the main area, the split's) and gone when it leaves it — the ones not kept once
 * opened (lib/views KEPT_SECTIONS live in the window and are moved instead). Its screen and what it is given — as its
 * module says (`app/<id>/view.ts`). One place for both areas.
 */
const props = defineProps<{ id: View; settings: PublicSettings }>()
const emit = defineEmits<{ settings: [s: PublicSettings] }>()
const screen = computed(() => viewOf(props.id))
</script>

<template>
  <component :is="screen.view" v-bind="screen.bind?.({ settings: props.settings, setSettings: (s) => emit('settings', s) })" />
</template>
