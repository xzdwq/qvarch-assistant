<script setup lang="ts">
import FoldHead from '../../ui/FoldHead.vue'
import { useBlockFold } from '../../ui/blockFold'
import { useBlockReadonly } from '../../ui/blockReadonly'
import { computed, ref } from 'vue'
import { BOARD_MODES, boardDocOf, boardHeightOf, boardModeOf, boardPathOf, withBoardHeight, withBoardMode, type BoardMode } from './model'
import HeightGrip from '../../ui/HeightGrip.vue'
import { pathOfShared } from '@nb/workspace/sharedAttachments'
import { imageEmbed } from '@shared/vault'
import { doc, setText } from '@nb/workspace/noteDocs'
import { files, tree } from '@nb/workspace/vaultTreeStore'
import { openFile } from '@nb/workspace/paneLayout'
import { sharedPathHere } from '@nb/workspace/sharedFolders'
import BoardView from '@renderer/components/BoardView.vue'
import Icon from '@renderer/components/Icon.vue'
import MenuButton, { type MenuItem } from '@renderer/components/MenuButton.vue'

/**
 * A board in the note, always as it is now (drawn on elsewhere — it changes here too): only shown (whole), or drawn
 * on right there (its tools, the pen of the tablet — several boards on screen, the pen goes between them from an
 * edge; the plain wheel scrolls the note, Ctrl + the wheel zooms). «Снимок» — its picture copied, or put in its place.
 */
const props = defineProps<{ src: string; onChange?: (src: string) => void }>()
/** Folded to its head (the host's fold, kept per block): the chevron at the head's start. */
const fold = useBlockFold()
const readonly = useBlockReadonly()
/** The board as the block names it (in a shared note — maybe in someone else's notebook). */
const written = computed(() => boardPathOf(props.src))
const inTree = (p: string) => {
  void files.value
  const find = (ns: typeof tree.value): boolean => ns.some((n) => n.path === p || (!!n.children && find(n.children)))
  return find(tree.value)
}
/** A shared note's board: its document (found by it only — a board of the same name here is someone's own). */
const sharedDoc = computed(() => boardDocOf(props.src))
/** The board here: a shared one — by its document; else the path as written, or the same board of a shared folder. */
const path = computed(() => {
  if (sharedDoc.value) return pathOfShared(sharedDoc.value) ?? ''
  return inTree(written.value) ? written.value : (sharedPathHere(written.value) ?? written.value)
})
/** (A note only read — its board is only shown.) */
const mode = computed<BoardMode>(() => (readonly.value ? 'view' : boardModeOf(props.src)))
const MODE_LABEL: Record<BoardMode, string> = { view: 'Смотреть', edit: 'Рисовать' }
const MODE_ICON: Record<BoardMode, string> = { view: 'eye', edit: 'penTool' }
const MODE_TITLE: Record<BoardMode, string> = {
  view: 'Только показывать: доска целиком, без инструментов',
  edit: 'Рисовать прямо в заметке (и ручкой планшета). Колесо — прокрутка заметки, Ctrl + колесо — масштаб',
}
function setMode(m: BoardMode): void {
  // the path stays as written (the others' notebooks know it so)
  if (m !== mode.value) props.onChange?.(withBoardMode(props.src, m))
}
/** Its height in the note: as the block keeps it; while its edge is dragged — as dragged. */
const dragH = ref<number>()
const height = computed(() => dragH.value ?? boardHeightOf(props.src))
function keepHeight(px: number): void {
  dragH.value = undefined
  props.onChange?.(withBoardHeight(props.src, px))
}
const d = computed(() => (path.value ? doc(path.value) : undefined))
const exists = computed(() => inTree(path.value))
const name = computed(() => ((path.value || written.value).split('/').pop() ?? '').replace(/\.qboard$/i, ''))
const view = ref<InstanceType<typeof BoardView>>()
const busy = ref(false)
const error = ref('')
const copied = ref(false)
/** The board's picture now, given to `use` (an empty board — said so, nothing done). */
async function withPicture(use: (png: Uint8Array) => Promise<void>): Promise<void> {
  if (!view.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const png = await view.value.pngBytes()
    if (!png) return void (error.value = 'Доска пуста — снимать нечего')
    await use(png)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}
const toPicture: MenuItem = {
  label: 'Преобразовать в снимок',
  icon: 'image',
  title: 'Сохранить картинку доски сейчас — она встанет на это место, связь с доской разорвётся',
  run: () => withPicture(async (png) => props.onChange?.(imageEmbed(await window.qa.vaultSaveImage(png)))),
}
/** What the picture of the board is for: copied (the board stays), or put in the board's place (the link gone). */
const pictureItems = computed<MenuItem[]>(() => [
  {
    label: 'Копировать в буфер',
    icon: 'copy',
    title: 'Картинка доски — в буфер обмена; доска остаётся на месте',
    run: () =>
      withPicture(async (png) => {
        await window.qa.copyImage(png)
        copied.value = true
        setTimeout(() => (copied.value = false), 1500)
      }),
  },
  ...(readonly.value ? [] : [toPicture]),
])
</script>

<template>
  <div class="bb tw:flex tw:flex-col tw:gap-8 tw:pt-8 tw:pr-10 tw:pb-10 tw:pl-10 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel">
    <div class="bb-h tw:flex tw:items-center tw:gap-10 tw:min-w-0 tw:text-[12.5px]">
      <FoldHead icon="presentation" kind="Доска" :fold="fold" />
      <b class="tw:overflow-hidden tw:text-text-hi tw:text-ellipsis tw:whitespace-nowrap">{{ name || 'не выбрана' }}</b>
      <span class="bb-live tw:text-up-fg tw:text-[11px]" title="Доска та же, что в своей вкладке — изменения видны сразу">● вживую</span>
      <span v-if="exists" class="seg tw:inline-flex tw:flex-none tw:border tw:border-border-2 tw:rounded-[6px] tw:overflow-hidden" @mousedown.prevent>
        <button v-for="m in BOARD_MODES" :key="m" class="nb-edit tw:inline-flex tw:items-center tw:gap-4 tw:h-22 tw:py-0 tw:px-7 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[11.5px] tw:[&.on]:bg-accent/20 tw:[&.on]:text-accent-fg" :class="{ on: mode === m }" :title="MODE_TITLE[m]" @click="setMode(m)"><Icon :name="MODE_ICON[m]" :size="12" />{{ MODE_LABEL[m] }}</button>
      </span>
      <span v-if="error" class="bb-err tw:text-down-fg">{{ error }}</span>
      <span class="grow tw:flex-1"></span>
      <button class="tw:inline-flex tw:items-center tw:gap-5 tw:h-26 tw:py-0 tw:px-9 tw:text-[12px]" v-if="exists" title="Открыть доску для рисования" @mousedown.prevent @click="openFile(path)"><Icon name="external" :size="13" />Открыть</button>
      <MenuButton v-if="exists" icon="image" :label="busy ? 'Снимаю…' : copied ? 'Скопировано' : 'Снимок'" title="Картинка доски: в буфер обмена или на место доски" :disabled="busy" :width="220" btn-class="tw:h-26" :items="pictureItems" />
    </div>
    <template v-if="!fold || fold.open">
    <div v-if="!exists" class="bb-miss tw:p-16 tw:text-muted tw:text-[13px]">{{ sharedDoc ? `Доска «${name}» общая — она появится здесь, как только придёт с сервера.` : `Доска «${name || path}» не найдена — её удалили, переименовали или она не в общей папке.` }}</div>
    <div v-else-if="d?.loaded" class="bb-view tw:overflow-hidden tw:rounded-[6px]" :style="{ height: `${height}px` }">
      <BoardView v-if="mode === 'edit'" ref="view" :key="`e:${path}`" :path="path" :text="d.text" inline @change="(t) => setText(path, t)" @warn="(t) => (error = t)" />
      <BoardView v-else ref="view" :key="`v:${path}`" :path="path" :text="d.text" preview />
    </div>
    <div v-else class="bb-miss tw:p-16 tw:text-muted tw:text-[13px]">Загружаю…</div>
    <HeightGrip v-if="exists && d?.loaded && onChange" :height="height" @drag="(h) => (dragH = h)" @done="keepHeight" />
    </template>
  </div>
</template>

<style scoped src="./BlockBoard.css"></style>
