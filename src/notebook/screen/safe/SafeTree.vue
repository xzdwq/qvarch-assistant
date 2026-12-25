<script setup lang="ts">
/**
 * «Сейф» under the notes' tree: the documents under a PIN, one flat list — nothing is dragged into it, out of it or
 * into folders. A click opens a tab (with its PIN); its menu — rename, lock, delete.
 */
import { computed, nextTick, ref } from 'vue'
import { remoteError } from '@shared/remoteError'
import type { SafeDoc } from '@shared/safe/safe'
import Icon, { type IconName } from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { storedRef } from '@renderer/lib/storedRef'
import { openWhile, type PopoverPoint } from '@renderer/lib/usePopover'
import { curPane } from '@nb/workspace/paneLayout'
import { deleteSafeDoc, lockSafe, openSafeDoc, openSafeTab, renameSafeDoc } from '@nb/workspace/safeDocs'
import { safeHasPin, safeList } from '@nb/workspace/safeTitles'
import { safePath } from '@shared/safe/safePath'
import { useNotebookScreen } from '../notebookScreen'
import { SAFE_PIN_TITLE } from './pinTitles'
import SafePinDialog from './SafePinDialog.vue'

const { toast, safeNew } = useNotebookScreen()
/** Done, or its reason said. */
const attempt = (work: Promise<unknown>) => void work.catch((e) => toast.say(remoteError(e)))
const folded = storedRef('qa.nb.safeFolded', false)
/** The window of the safe's own PIN. */
const pinOpen = ref(false)
const HEAD_BTN = 'tw:inline-flex tw:items-center tw:justify-center tw:flex-none tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r1 tw:bg-transparent tw:text-muted tw:hover:bg-wash/10 tw:hover:text-text'

const menu = ref<{ doc: SafeDoc; at: HTMLElement | PopoverPoint }>()
const menuOpen = openWhile(menu)
const items = computed<Array<{ label: string; icon: IconName; off?: boolean; run: (d: SafeDoc) => void }>>(() => {
  const d = menu.value?.doc
  if (!d) return []
  return [
    { label: 'Переименовать', icon: 'pencil', off: d.noKey, run: startRename },
    { label: 'Заблокировать', icon: 'lock', off: !openSafeDoc(d.id), run: (x) => attempt(lockSafe(x.id)) },
    { label: 'Удалить', icon: 'trash', run: remove },
  ]
})
function pick(run: (d: SafeDoc) => void): void {
  const d = menu.value?.doc
  menu.value = undefined
  if (d) run(d)
}
function remove(d: SafeDoc): void {
  if (confirm(`Удалить «${d.title}» из Сейфа? Зашифрованный файл уйдёт в корзину Windows.`)) attempt(deleteSafeDoc(d.id))
}

const listEl = ref<HTMLElement>()
const renaming = ref<{ id: string; text: string }>()
function startRename(d: SafeDoc): void {
  renaming.value = { id: d.id, text: d.title }
  void nextTick(() => listEl.value?.querySelector('input')?.select())
}
function endRename(keep: boolean): void {
  const r = renaming.value
  renaming.value = undefined
  if (keep && r?.text.trim() && r.text.trim() !== safeList.value.find((d) => d.id === r.id)?.title) attempt(renameSafeDoc(r.id, r.text))
}
</script>

<template>
  <section class="tw:flex-none tw:flex tw:flex-col tw:max-h-[40%] tw:min-h-30 tw:border-t tw:border-t-border">
    <header class="tw:group/safe tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-30 tw:px-12 tw:text-muted tw:text-[11px] tw:font-semibold tw:uppercase tw:tracking-[0.06em] tw:cursor-pointer tw:select-none tw:hover:text-text" title="Документы под ПИН: зашифрованы, не видны поиску, графу и ИИ" @click="folded = !folded">
      <Icon :name="folded ? 'chevronRight' : 'chevronDown'" :size="11" class="tw:flex-none" /><Icon name="lock" :size="12" class="tw:flex-none tw:text-warn" />
      <span class="tw:flex-1 tw:min-w-0 tw:truncate">Сейф</span>
      <button :class="HEAD_BTN" :title="safeHasPin ? 'Сменить ПИН сейфа' : 'Задать ПИН сейфа — общий для документов'" @click.stop="pinOpen = true"><Icon name="keyboard" :size="13" /></button>
      <button :class="HEAD_BTN" title="Новый документ под ПИН" @click.stop="safeNew = true"><Icon name="plus" :size="13" /></button>
      <span class="tw:flex-none tw:font-data tw:text-[10.5px] tw:text-dim">{{ safeList.length }}</span>
    </header>
    <div v-if="!folded" ref="listEl" class="tw:min-h-0 tw:overflow-y-auto tw:px-6 tw:pb-6">
      <div
        v-for="d in safeList"
        :key="d.id"
        class="tw:group/sd tw:flex tw:items-center tw:gap-7 tw:h-28 tw:pl-10 tw:pr-6 tw:rounded-r2 tw:text-text-2 tw:text-[13px] tw:cursor-pointer tw:select-none tw:hover:not-[&.cur]:bg-wash/5 tw:[&.cur]:bg-warn/16 tw:[&.cur]:text-text-hi"
        :class="{ cur: curPane()?.active === safePath(d.id) }"
        :title="`${openSafeDoc(d.id) ? 'Открыт' : 'Закрыт'} · ${SAFE_PIN_TITLE[d.pin]}`"
        @click="openSafeTab(d.id, $event.ctrlKey || $event.metaKey)"
        @contextmenu.prevent="menu = { doc: d, at: { x: $event.clientX, y: $event.clientY } }"
      >
        <Icon :name="openSafeDoc(d.id) ? 'lockOpen' : 'lock'" :size="12" class="tw:flex-none" :class="openSafeDoc(d.id) ? 'tw:text-warn' : 'tw:text-muted'" />
        <input v-if="renaming?.id === d.id" v-model="renaming.text" class="tw:flex-1 tw:min-w-0 tw:h-22 tw:text-[13px]" spellcheck="false" @click.stop @keydown.enter.prevent="endRename(true)" @keydown.esc.stop.prevent="endRename(false)" @blur="endRename(true)" />
        <span v-else class="tw:flex-1 tw:min-w-0 tw:truncate">{{ d.title }}</span>
        <button class="tw:hidden tw:group-hover/sd:inline-flex tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text-hi" title="Ещё" @click.stop="menu = menu?.doc.id === d.id ? undefined : { doc: d, at: $event.currentTarget as HTMLElement }"><Icon name="more" :size="12" /></button>
      </div>
      <p v-if="!safeList.length" class="tw:m-0 tw:py-4 tw:px-10 tw:text-muted tw:text-[12px]">Пусто — «+» справа</p>
    </div>
    <Popover v-model:open="menuOpen" :anchor="menu?.at" :width="190" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
      <button v-for="m in items" :key="m.label" class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:hover:enabled:bg-hover tw:disabled:opacity-45" :disabled="m.off" @click="pick(m.run)"><Icon :name="m.icon" :size="12" class="tw:text-muted" />{{ m.label }}</button>
    </Popover>
    <SafePinDialog v-if="safeNew" what="new" @close="safeNew = false" />
    <SafePinDialog v-if="pinOpen" what="safe" @close="pinOpen = false" />
  </section>
</template>
