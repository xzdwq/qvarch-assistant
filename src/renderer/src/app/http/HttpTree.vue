<script setup lang="ts">
/** The collection's tree: requests in folders (drag to move, rename, copy, remove); over and under it — the features' own. */
import { computed, ref } from 'vue'
import type { HttpFolder, HttpNode } from '@shared/http'
import { requestMark } from '@shared/httpCollection'
import Icon from '../../components/Icon.vue'
import MenuButton, { type MenuItem } from '../../components/MenuButton.vue'
import { addsOf, partsOf } from './httpFeatureViews'
import { ICON_BTN } from './httpLook'
import { vFocusSelect as vFocus } from '../../lib/focusSelect'
import { going } from '../../lib/httpRuns'
import { useHttpView } from './httpViewContext'

const { collection, side } = useHttpView()
const { doc, loaded, failure, sel, query, rows, varMap, renaming, addRequest, addFolder, remove, duplicate, onRowClick, dropNode } = collection
const { sideHidden, page, drawer, dragSide } = side
const BAR = partsOf('treeBar')
const DRAWERS = partsOf('drawer')
const opened = computed(() => DRAWERS.find((d) => d.id === drawer.value))
/** «+»: all that brings a new thing into the collection. */
const ADD: MenuItem[] = [
  { label: 'Запрос', icon: 'plus', run: addRequest },
  { label: 'Папка', icon: 'folderPlus', run: addFolder },
  ...addsOf(collection).map((x, i) => ({ ...x, separated: !i })),
]
/** A row opened: a feature's page gives way to it. */
function openRow(n: HttpNode): void {
  page.value = undefined
  onRowClick(n)
}

// drag & drop: onto a folder — into it; onto a request — before it; onto the empty space — to the top level
const dragId = ref<string>()
const dropOn = ref<string>()
function onDrop(target?: HttpNode): void {
  const id = dragId.value
  dragId.value = undefined
  dropOn.value = undefined
  if (id) dropNode(id, target)
}
</script>

<template>
    <aside class="tree tw:relative tw:flex tw:flex-col tw:min-h-0 tw:border-r tw:border-r-border tw:bg-panel">
      <div class="tbar tw:flex tw:items-center tw:gap-2 tw:h-38 tw:pt-0 tw:pr-6 tw:pb-0 tw:pl-12 tw:border-b tw:border-b-border">
        <button class="shide tw:flex-none tw:rounded-r2 tw:mt-0 tw:mr-4 tw:mb-0 tw:-ml-6 tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-26 tw:p-0 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg tw:hover:bg-hover tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2" title="Скрыть панель" @click="sideHidden = true"><Icon name="sidebar" :size="14" /></button>
        <component :is="b.view" v-for="b in BAR" :key="b.id" />
        <MenuButton icon="plus" title="Добавить: запрос, папку, cURL, из Postman" :items="ADD" :width="290" btn-class="tw:[&&]:w-28 tw:[&&]:text-muted" />
      </div>
      <label v-if="doc.items.length" class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-30 tw:pl-12 tw:pr-6 tw:border-b tw:border-b-border tw:text-muted">
        <Icon name="search" :size="12" class="tw:flex-none" />
        <input v-model="query" class="tw:flex-1 tw:min-w-0 tw:h-24 tw:p-0 tw:border-0 tw:bg-transparent tw:text-[12.5px]" placeholder="Найти: имя, метод, адрес" spellcheck="false" autocomplete="off" @keydown.esc="query = ''" />
        <button v-if="query" :class="ICON_BTN" title="Сбросить поиск" @click="query = ''"><Icon name="x" :size="12" /></button>
      </label>
      <span class="sgrip tw:absolute tw:top-0 tw:-right-3 tw:bottom-0 tw:z-3 tw:w-6 tw:cursor-col-resize tw:hover:bg-accent-line" title="Ширина панели" @pointerdown="dragSide"></span>
      <div class="rows tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:py-4 tw:px-0" @dragover.prevent @drop.self="onDrop()">
        <div
          v-for="r in rows"
          :key="r.node.id"
          class="row tw:group/row tw:flex tw:items-center tw:gap-7 tw:h-30 tw:pr-6 tw:border-l-2 tw:border-l-transparent tw:whitespace-nowrap tw:text-[12.5px] tw:cursor-default tw:select-none tw:hover:not-[&.sel]:bg-hover tw:[&.sel]:border-l-accent tw:[&.sel]:bg-accent-soft tw:[&.drop]:[box-shadow:var(--shadow-ring-accent)] tw:[&.dragging]:opacity-40 tw:[&.folder]:font-semibold tw:[&.folder]:text-text-hi"
          :class="{ sel: sel === r.node.id, folder: r.node.type === 'folder', drop: dropOn === r.node.id, dragging: dragId === r.node.id }"
          :style="{ paddingLeft: `${8 + r.depth * 14}px` }"
          draggable="true"
          @dragstart="dragId = r.node.id"
          @dragend="(dragId = undefined), (dropOn = undefined)"
          @dragover.prevent="dropOn = r.node.id"
          @dragleave="dropOn === r.node.id && (dropOn = undefined)"
          @drop.stop="onDrop(r.node)"
          @click="openRow(r.node)"
          @dblclick.stop="renaming = r.node.id"
        >
          <template v-if="r.node.type === 'folder'">
            <Icon :name="(r.node as HttpFolder).open ? 'folderOpen' : 'folder'" :size="14" class="fi tw:[&&]:flex-none tw:text-warn" />
          </template>
          <b v-else class="mt tw:flex-none tw:w-34 tw:font-data tw:text-[9.5px] tw:font-bold" :style="{ color: requestMark(r.node, varMap).color }">{{ requestMark(r.node, varMap).label }}</b>
          <input v-if="renaming === r.node.id" v-model="r.node.name" class="ren tw:flex-1 tw:min-w-0 tw:h-22 tw:py-0 tw:px-6 tw:text-[12.5px]" spellcheck="false" @click.stop @keydown.enter="renaming = undefined" @keydown.esc="renaming = undefined" v-focus @blur="renaming = undefined" />
          <span v-else class="nm tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis">{{ r.node.name }}</span>
          <i v-if="going.get(r.node.id)?.live" class="livedot tw:flex-none tw:w-6 tw:h-6 tw:mx-4 tw:rounded-full tw:bg-up" title="Соединение открыто"></i>
          <span class="acts tw:hidden tw:gap-1 tw:group-hover/row:inline-flex" @click.stop>
            <button class="tw:inline-flex tw:p-3 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2" title="Переименовать" @click="renaming = r.node.id"><Icon name="pencil" :size="12" /></button>
            <button class="tw:inline-flex tw:p-3 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2" title="Копия" @click="duplicate(r.node)"><Icon name="copy" :size="12" /></button>
            <button class="tw:inline-flex tw:p-3 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi tw:[.seg_button+&]:border-l tw:[.seg_button+&]:border-l-border-2" title="Удалить" @click="remove(r.node)"><Icon name="trash" :size="12" /></button>
          </span>
        </div>
        <p v-if="failure" class="tw:m-12 tw:text-down-fg tw:text-[12px]">{{ failure }}</p>
        <p v-if="loaded && !rows.length" class="none tw:m-12 tw:text-muted tw:text-[12px]">{{ query ? 'Ничего не найдено' : 'Пусто — создайте запрос или папку' }}</p>
      </div>
      <div v-if="opened" class="vars tw:max-h-[45%] tw:overflow-auto tw:p-8 tw:border-t tw:border-t-border"><component :is="opened.view" /></div>
    </aside>
</template>
