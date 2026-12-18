<script setup lang="ts">
import type { PublicSettings } from '@shared/types'
import { dayFocus, openPlace, type View } from '../../lib/views'
import HttpView from '../HttpView.vue'
import ReleaseView from '../ReleaseView.vue'
import SettingsView from '../SettingsView.vue'
import WorkView from '../WorkView.vue'

/**
 * A section made where it is shown (the main area, the split's) and gone when it leaves it — the ones not kept once
 * opened (lib/views KEPT_SECTIONS live in the window and are moved instead). One place for both areas.
 */
defineProps<{ id: View; settings: PublicSettings }>()
const emit = defineEmits<{ settings: [s: PublicSettings] }>()
</script>

<template>
  <WorkView v-if="id === 'work'" :settings="settings" :focus="dayFocus" @settings="openPlace('settings')" />
  <ReleaseView v-else-if="id === 'release'" />
  <HttpView v-else-if="id === 'http'" />
  <SettingsView v-else-if="id === 'settings'" :settings="settings" @changed="(s) => emit('settings', s)" />
</template>
