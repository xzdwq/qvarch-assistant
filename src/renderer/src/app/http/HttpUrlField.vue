<script setup lang="ts">
/** The request's address: typed with its `{{variables}}`; out of focus their values are shown in their places. */
import { computed, ref } from 'vue'
import { varHints } from '@shared/httpEnv'
import { pieceShown, pieceTitle, varPieces, type VarPiece } from '@shared/varPieces'
import { VAR_MISSING, VAR_VALUE } from '../../lib/varLook'
import { useHttpView } from './httpViewContext'

defineOptions({ inheritAttrs: false })
const url = defineModel<string>({ required: true })
const { doc } = useHttpView().collection
const field = ref<HTMLInputElement>()
const focused = ref(false)
const hints = computed(() => new Map(varHints(doc).map((h) => [h.name, h])))
const pieces = computed(() => varPieces(url.value, (name) => hints.value.get(name)))
/** (an address with no variables is the field itself) */
const shown = computed(() => !focused.value && pieces.value.some((p) => p.name !== undefined))
const look = (p: VarPiece) => (p.name === undefined ? '' : p.hint ? VAR_VALUE : VAR_MISSING)

/** Where in the address a click falls: in the text — there, on a value — after its variable, past the end — the end. */
function placeAt(e: MouseEvent): number {
  const hit = document.caretPositionFromPoint(e.clientX, e.clientY)
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-piece]') : null
  const piece = el && pieces.value[Number(el.dataset.piece)]
  if (!piece) return url.value.length
  return piece.name === undefined && hit && el.contains(hit.offsetNode) ? piece.from + hit.offset : piece.to
}
/** Pressed over the values: the field takes the focus (and any other button's menu is the field's). */
function enter(e: MouseEvent): void {
  const at = placeAt(e)
  if (e.button === 0) e.preventDefault()
  field.value?.focus()
  field.value?.setSelectionRange(at, at)
}
</script>

<template>
  <span class="tw:relative tw:flex tw:flex-1 tw:min-w-0">
    <input ref="field" v-model="url" v-bind="$attrs" class="url tw:flex-1 tw:min-w-0 tw:font-data tw:text-[13px]" :class="{ 'tw:text-transparent': shown }" spellcheck="false" autocomplete="off" @focus="focused = true" @blur="focused = false" />
    <span v-if="shown" class="urlshown tw:absolute tw:inset-0 tw:flex tw:items-center tw:px-9 tw:overflow-hidden tw:whitespace-pre tw:cursor-text tw:font-data tw:text-[13px]" aria-hidden="true" @mousedown="enter">
      <span v-for="(p, i) in pieces" :key="i" :data-piece="i" class="tw:flex-none" :class="look(p)" :title="pieceTitle(p)">{{ pieceShown(p) }}</span>
    </span>
  </span>
</template>
