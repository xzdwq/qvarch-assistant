<script setup lang="ts">
import { computed } from 'vue'
import { loadTree, tree } from '@nb/workspace/vaultTreeStore'
import type { VaultNode } from '@shared/vault'
import SuggestInput from '../SuggestInput.vue'
import { FORM_UI } from './formUi'

/** A folder of the notebook: one that is there, or a new one's path (nothing — the root). */
const value = defineModel<string>({ required: true })
if (!tree.value.length) void loadTree()
const foldersOf = (list: readonly VaultNode[]): string[] => list.filter((n) => n.dir).flatMap((n) => [n.path, ...foldersOf(n.children ?? [])])
const folders = computed(() => foldersOf(tree.value))
</script>

<template>
  <SuggestInput v-model="value" :class="FORM_UI.field" :options="folders" placeholder="корень блокнота" />
</template>
