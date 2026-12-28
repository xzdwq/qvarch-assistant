<script setup lang="ts">
import { useBlockFold } from '../../ui/blockFold'
import { computed, ref } from 'vue'
import { brokenPathsText, interpolate } from '@nb/domain/values'
import { blockRunKey } from '@nb/domain/noteBlocks'
import { envAtLine, hiddenMask, noteRun } from '@nb/engine'
import { HIDDEN_ON_SCREEN } from '@shared/notebook/hiddenFields'
import { doc } from '@nb/workspace/noteDocs'
import { useFold } from '@renderer/lib/foldState'
import { copyMd } from '@renderer/lib/copyMd'
import { useFlash } from '@renderer/lib/useFlash'
import CodeArea from '@renderer/components/CodeArea.vue'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import ResizableOutput from '../../ui/ResizableOutput.vue'
import RunHead from '../../ui/RunHead.vue'
import { useFenceSource } from '../../ui/useFenceSource'
import { runBlockSettings } from '../../ui/blockSettings'
import { batchToggle } from '../../ui/batchToggle'

/**
 * «Текст по шаблону» (```md template name=…): Markdown — bold, lists, tables, emoji, quotes — with {{ values }} of the
 * note, filled as they are (nothing to run): shown as it reads, copied formatted (a chat, Jira, an e-mail) and as
 * text, published under its name. In a loop — filled on every pass: all the texts together under it.
 */
const props = defineProps<{ src: string; path: string; line: number; inLoop?: boolean; onChange?: (src: string) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const fence = useFenceSource(props)
/** Its settings behind the gear (what it hides from the AI). */
const settings = runBlockSettings(fence, props)
const { parts, body } = fence
const rename = (name: string | undefined) => fence.patchInfo({ name })
const batch = batchToggle(fence)
const key = computed(() => blockRunKey(parts.value.info.name, 'tpl', props.line, parts.value.info.id))

/** The text filled with the note's values now (what is missing — said, the text not published with holes). */
const filled = computed(() => {
  if (props.inLoop) return undefined
  // (the env's values are read through Vue: the text follows them)
  return interpolate(body.value, envAtLine(props.path, props.line, doc(props.path).text).values())
})
/** The paths into the note's values that are wrong (the value is there): said apart from the values not there yet. */
const broken = computed(() => filled.value?.broken ?? [])
/** The text as shown: the notes' hidden values in it masked, until the eye shows them (in memory only). */
const revealHidden = ref(false)
const shownText = computed(() => (filled.value ? (revealHidden.value ? filled.value.text : hiddenMask().text(filled.value.text, HIDDEN_ON_SCREEN)) : ''))
const hasHidden = computed(() => !!filled.value && hiddenMask().text(filled.value.text) !== filled.value.text)
const missing = computed(() => [...new Set(filled.value?.missing ?? [])].filter((m) => !broken.value.some((b) => b.path === m)))
/** Its last run — the text sent into the chat, or why not (`chat` only). */
const sent = computed(() => noteRun(props.path).runs[key.value])
const missingText = computed(() => missing.value.map((m) => `{{${m}}}`).join(', '))
const brokenText = computed(() => [...new Set(broken.value.map((b) => `{{${b.path}}}`))].join(', '))
// (published under its name by the note itself, when whole — syncTemplates: the ones off screen too)
const open = useFold(() => `${props.path}#${key.value}#result`, true)
const { shown: copied, flash } = useFlash(1500)
async function copy(): Promise<void> {
  if (!filled.value) return
  await copyMd(filled.value.text)
  flash(true)
}
</script>

<template>
  <div class="bt tw:contain-[inline-size] tw:flex tw:flex-col tw:gap-6 tw:pt-8 tw:pr-10 tw:pb-10 tw:pl-10 tw:border tw:border-border tw:[&&]:border-l-3 tw:[&&]:border-l-(--block-tpl) tw:rounded-[8px] tw:bg-panel">
    <RunHead :settings="settings" :fold="fold" :batch="batch" icon="note" kind="Шаблон" :name="parts.info.name" :can-run="false" name-placeholder="текст" @rename="rename">
      <button
        class="nb-edit tw:inline-flex tw:items-center tw:gap-4 tw:h-22 tw:py-0 tw:px-6 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg"
        :class="{ on: parts.info.chat }"
        :title="parts.info.chat ? 'Текст уходит в чат документа при каждом выполнении (@ИИ · … в нём зовёт ИИ). Клик — не отправлять' : 'Отправлять заполненный текст в чат документа при каждом выполнении (в том числе по расписанию); @ИИ · … в тексте позовёт ИИ'"
        @mousedown.prevent
        @click="fence.patchInfo({ chat: !parts.info.chat })"
      >
        <Icon name="send" :size="12" />в чат
      </button>
    </RunHead>
    <template v-if="!fold || fold.open">
    <div class="bt-ed"><CodeArea v-model="body" lang="markdown" :min-height="40" placeholder="✅ **{{ user.body.data.email }}** — {{ rows[0].status }}" /></div>
    <div v-if="filled" class="bt-res tw:border tw:border-border-2 tw:rounded-[8px] tw:bg-bg">
      <div class="bt-rh tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:py-2 tw:px-6 tw:border-b tw:border-b-border tw:text-[12.5px] tw:whitespace-nowrap">
        <button class="fold tw:inline-grid tw:flex-none tw:place-items-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :title="open ? 'Свернуть' : 'Показать'" @mousedown.prevent @click="open = !open"><Icon name="chevronRight" :size="12" :style="open ? 'transform: rotate(90deg)' : ''" /></button>
        <b>Текст</b>
        <span v-if="broken.length" class="warn tw:overflow-hidden tw:text-warn-fg tw:text-[12px] tw:text-ellipsis" :title="brokenPathsText(broken)">неверный путь: {{ brokenText }}</span>
        <span v-else-if="missing.length" class="warn tw:overflow-hidden tw:text-warn-fg tw:text-[12px] tw:text-ellipsis" title="Выполните блоки, которые дают эти значения">нет значения: {{ missingText }}</span>
        <span v-else-if="parts.info.name" class="muted tw:text-muted">→ {{ '{' }}{{ '{' }}{{ parts.info.name }}{{ '}' }}{{ '}' }}</span>
        <span class="grow tw:flex-1"></span>
        <button v-if="hasHidden" class="ib tw:inline-grid tw:flex-none tw:place-items-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" :title="revealHidden ? 'Скрыть значения снова' : 'Показать скрытые значения (ИИ их не видит)'" @mousedown.prevent @click="revealHidden = !revealHidden"><Icon :name="revealHidden ? 'eyeOff' : 'eye'" :size="13" /></button>
        <button class="ib tw:inline-grid tw:flex-none tw:place-items-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:hover:enabled:border-border-3" :title="copied ? 'Скопировано' : 'Копировать: с оформлением (чат, Jira, письмо) и как текст Markdown'" @mousedown.prevent @click="copy"><Icon :name="copied ? 'check' : 'copy'" :size="13" /></button>
      </div>
      <ResizableOutput v-if="open" :height="parts.info.h" @keep="(h) => fence.patchInfo({ h })"><Markdown class="bt-md tw:py-6 tw:px-12 tw:select-text" :text="shownText" /></ResizableOutput>
    </div>
    <p v-if="parts.info.chat" class="tw:m-0 tw:min-w-0 tw:truncate tw:text-[11.5px]" :class="sent?.state === 'error' ? 'tw:text-down-fg' : 'tw:text-muted'" :title="sent?.error ?? ''">
      <template v-if="sent?.state === 'error'">Не отправлено: {{ sent.error }}</template>
      <template v-else-if="sent?.state === 'ok'">Отправлено в чат документа · {{ new Date(sent.at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }}</template>
      <template v-else>Уйдёт в чат документа при выполнении («Выполнить всё», расписание)</template>
    </p>
    </template>
  </div>
</template>

<style scoped src="./BlockTpl.css"></style>
