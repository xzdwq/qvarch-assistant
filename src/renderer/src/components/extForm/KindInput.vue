<script setup lang="ts">
import { computed } from 'vue'
import { kindIcon, kindLabel, kinds } from '../../lib/palette'
import MenuButton from '../MenuButton.vue'

/** A kind of work, of the ones the app has. */
const value = defineModel<string>({ required: true })
const items = computed(() => kinds.value.filter((k) => !k.hidden || k.id === value.value).map((k) => ({ label: k.label, icon: k.icon, run: () => (value.value = k.id) })))
</script>

<template>
  <MenuButton :label="kindLabel(value)" :icon="kindIcon(value)" :items="items" btn-class="tw:h-28!" />
</template>
