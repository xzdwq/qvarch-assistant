<script setup lang="ts">
import { FORM_UI } from './formUi'

/** A line of text. */
const value = defineModel<string>({ required: true })
</script>

<template>
  <input v-model="value" :class="FORM_UI.field" spellcheck="false" />
</template>
