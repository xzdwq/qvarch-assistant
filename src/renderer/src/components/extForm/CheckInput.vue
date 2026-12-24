<script setup lang="ts">
/** Yes or no. */
const value = defineModel<boolean>({ required: true })
</script>

<template>
  <input v-model="value" type="checkbox" class="tw:my-7" />
</template>
