<script setup lang="ts">
/** The picker of a toolbar command run in a block's field (a table's cell): beside the field, its pick put there. */
import type { Component } from 'vue'
import Popover from '@renderer/components/Popover.vue'
import EmojiPick from '@renderer/components/EmojiPick.vue'
import CurrencyPick from '@renderer/components/CurrencyPick.vue'
import type { FieldPick } from '@nb/commands/command'
import type { FieldCommands } from './useFieldCommands'

const props = defineProps<{ fc: FieldCommands }>()
const { picking, open, pick } = props.fc
/** Each picker's view: it emits `pick` with the text. */
const PICKERS: Record<FieldPick, Component> = { emoji: EmojiPick, currency: CurrencyPick }
</script>

<template>
  <Popover v-if="picking" v-model:open="open" :anchor="picking.field" :width="340" class="tw:fixed tw:z-5000" @pointerdown.stop>
    <component :is="PICKERS[picking.kind]" @pick="pick" />
  </Popover>
</template>
