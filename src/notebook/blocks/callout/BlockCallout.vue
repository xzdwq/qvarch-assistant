<script setup lang="ts">
import FoldHead from '../../ui/FoldHead.vue'
import { useBlockFold } from '../../ui/blockFold'
import { computed, onMounted, ref, watch } from 'vue'
import { useDrawnText } from '../../ui/useDrawnText'
import { CALLOUTS, calloutMd, parseCallout, type CalloutModel } from './model'
import Icon from '@renderer/components/Icon.vue'
import { onReadonlyStart } from '@nb/ui/blockReadonly'
import Markdown from '@renderer/components/Markdown.vue'

/** A callout: a coloured box (заметка, информация, совет, готово, внимание, опасно) with a title and text. */
const props = defineProps<{ src: string; autofocus?: boolean; onChange?: (src: string) => void; onExit?: (dir: 1 | -1) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const c = ref<CalloutModel>(parseCallout(props.src))
let mine = props.src
watch(
  () => props.src,
  (s) => {
    if (s === mine) return
    mine = s
    c.value = parseCallout(s)
  },
)
let timer: ReturnType<typeof setTimeout> | undefined
function save(now = false): void {
  clearTimeout(timer)
  timer = undefined
  const go = () => {
    timer = undefined
    const md = calloutMd(c.value)
    if (md === mine) return
    mine = md
    props.onChange?.(md)
  }
  if (now) go()
  else timer = setTimeout(go, 250)
}
onReadonlyStart(() => timer && save(true))
const def = computed(() => CALLOUTS.find((x) => x.id === c.value.type) ?? CALLOUTS[0])
const open = ref(false)
const bodyEl = ref<HTMLTextAreaElement>()
/** The text drawn as Markdown until it is edited (ui/useDrawnText). */
const { editing, drawn, edit: editBody, onDrawnDown, leave: leaveBody } = useDrawnText(() => c.value.body, bodyEl, () => save(true))
const titleEl = ref<HTMLInputElement>()
onMounted(() => props.autofocus && titleEl.value?.focus())
function onTitleKey(e: KeyboardEvent): void {
  switch (e.key) {
    case 'Enter':
    case 'ArrowDown':
      e.preventDefault()
      void editBody()
      break
    case 'ArrowUp':
      e.preventDefault()
      props.onExit?.(-1)
      break
  }
}
// arrows leave the text only from its first / last line
function onBodyKey(e: KeyboardEvent): void {
  const el = e.target as HTMLTextAreaElement
  switch (e.key) {
    case 'ArrowDown':
      if (el.value.slice(el.selectionEnd).includes('\n')) return
      e.preventDefault()
      props.onExit?.(1)
      break
    case 'ArrowUp':
      if (el.value.slice(0, el.selectionStart).includes('\n')) return
      e.preventDefault()
      titleEl.value?.focus()
      break
    case 'Escape':
      props.onExit?.(1)
      break
  }
}
</script>

<template>
  <div class="co tw:flex tw:flex-col tw:gap-2 tw:pt-8 tw:pr-12 tw:pb-10 tw:pl-12 tw:border tw:border-[color-mix(in_srgb,var(--c)_35%,transparent)] tw:[&&]:border-l-4 tw:[&&]:border-l-(--c) tw:rounded-[8px] tw:bg-[color-mix(in_srgb,var(--c)_8%,transparent)]" :style="{ '--c': def.color }">
    <div class="co-h tw:flex tw:items-center tw:gap-8">
      <FoldHead icon="flag" kind="Выноска" :fold="fold" />
      <button class="nb-still co-ic tw:inline-flex tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[6px] tw:bg-[color-mix(in_srgb,var(--c)_18%,transparent)] tw:text-(--c) tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :title="`${def.title} — сменить вид`" @mousedown.prevent @click="open = !open"><Icon :name="def.icon" :size="15" /></button>
      <input ref="titleEl" v-model="c.title" class="co-t tw:flex-1 tw:min-w-0 tw:h-28 tw:py-0 tw:px-2 tw:border-0 tw:bg-transparent tw:text-(--c) tw:[font-style:inherit] tw:[font-variant:inherit] tw:font-stretch-[inherit] tw:[font-size:inherit] tw:[line-height:inherit] tw:font-[inherit] tw:[&&]:font-semibold tw:outline-none tw:placeholder:text-[color-mix(in_srgb,var(--c)_70%,transparent)]" :placeholder="def.title" spellcheck="false" @input="save()" @blur="save(true)" @keydown="onTitleKey" />
    </div>
    <template v-if="!fold || fold.open">
    <div v-if="open" class="co-pick tw:flex tw:flex-wrap tw:gap-4 tw:pt-4 tw:pr-0 tw:pb-6 tw:pl-34">
      <button class="tw:inline-flex tw:items-center tw:gap-5 tw:h-26 tw:py-0 tw:px-8 tw:border tw:border-[color-mix(in_srgb,var(--c)_40%,transparent)] tw:rounded-[6px] tw:bg-transparent tw:text-(--c) tw:text-[12px] tw:[&.on]:bg-[color-mix(in_srgb,var(--c)_18%,transparent)]" v-for="x in CALLOUTS" :key="x.id" :class="{ on: x.id === c.type }" :style="{ '--c': x.color }" @mousedown.prevent @click="((c.type = x.id), (open = false), save(true))"><Icon :name="x.icon" :size="13" />{{ x.title }}</button>
    </div>
    <!-- the text as it reads (links open outside); a click — edited -->
    <Markdown v-if="drawn" class="co-md tw:pt-2 tw:pr-2 tw:pb-2 tw:pl-34 tw:cursor-text tw:[&&]:text-[1em] tw:[&&]:leading-[1.6]" :text="c.body" @mousedown="onDrawnDown" />
    <textarea v-else ref="bodyEl" v-model="c.body" class="co-b tw:min-h-0 tw:pt-2 tw:pr-2 tw:pb-2 tw:pl-34 tw:border-0 tw:bg-transparent tw:text-text tw:[font-style:inherit] tw:[font-variant:inherit] tw:[font-weight:inherit] tw:font-stretch-[inherit] tw:[font-size:inherit] tw:font-[inherit] tw:[&&]:leading-[1.6] tw:resize-none tw:field-sizing-content tw:outline-none" rows="1" placeholder="Текст" spellcheck="false" @focus="editing = true" @input="save()" @blur="leaveBody" @keydown="onBodyKey"></textarea>
    </template>
  </div>
</template>
