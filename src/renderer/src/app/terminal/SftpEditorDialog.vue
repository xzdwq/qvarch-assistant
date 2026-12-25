<script setup lang="ts">
/** A server's text file in an editor: one «Действия» menu — save to the server (Ctrl+S), as root, a copy to this PC, a backup next to it. */
import { computed, nextTick, ref, watch } from 'vue'
import { EditorState } from '@codemirror/state'
import CodeArea from '../../components/CodeArea.vue'
import Icon, { type IconName } from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import { useTermView } from './termViewContext'

/** Only \n ends a line: a file of mixed line ends keeps each as it is (the editor makes them all \n otherwise). */
const KEEP_ENDS = [EditorState.lineSeparator.of('\n')]

const { file, dirty, save, saveAs, backup, close } = useTermView().editor
const actionsBtn = ref<HTMLButtonElement>()
const actionsOpen = ref(false)
// (the menu is gone with the focus: back into the dialog, so Ctrl+S and Esc still reach it)
watch(actionsOpen, (on) => on || void nextTick(() => actionsBtn.value?.focus()))
interface FileAction {
  label: string
  icon: IconName
  hint: string
  /** The way Ctrl+S saves now. */
  key?: boolean
  off?: boolean
  run: () => void
}
const actions = computed<FileAction[]>(() => {
  const f = file.value
  if (!f) return []
  const still = f.busy || !dirty.value
  return [
    { label: 'Сохранить', icon: 'check', hint: 'На сервер от своего имени', key: !f.sudo, off: still, run: () => void save({ sudo: false }) },
    { label: 'Сохранить под sudo', icon: 'lock', hint: 'На сервер от имени root: спросит пароль sudo, если нужен; владелец и права файла не меняются', key: f.sudo, off: still, run: () => void save({ sudo: true }) },
    { label: 'Сохранить как…', icon: 'download', hint: 'Копия этого текста на этот ПК', run: () => void saveAs() },
    { label: 'Резервная копия', icon: 'copy', hint: 'Копия файла, как он сейчас на сервере, рядом с ним: имя.backup-дата_время', off: f.busy, run: () => void backup() },
  ]
})
function onKey(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}
</script>

<template>
  <div v-if="file" class="tw:fixed tw:inset-0 tw:z-1500 tw:flex tw:items-center tw:justify-center tw:bg-scrim" @keydown="onKey">
    <section class="tw:flex tw:flex-col tw:gap-8 tw:w-[min(1100px,calc(100vw-32px))] tw:h-[min(820px,calc(100vh-48px))] tw:p-12 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:[box-shadow:var(--shadow-pop-edge)]">
      <header class="tw:flex tw:flex-none tw:items-center tw:gap-6 tw:min-w-0 tw:whitespace-nowrap">
        <Icon name="file" :size="14" class="tw:flex-none tw:text-muted" />
        <b class="tw:flex-none tw:text-text-hi tw:text-[13px]">{{ file.name }}</b>
        <span v-if="dirty" class="tw:flex-none tw:text-warn-fg" title="Есть несохранённые изменения">●</span>
        <span v-if="file.sudo" class="tw:flex-none tw:inline-flex tw:items-center tw:gap-3 tw:px-6 tw:rounded-full tw:bg-warn/18 tw:text-warn-fg tw:text-[11px]" title="Файл открыт или в последний раз сохранён от имени root (sudo); владелец и права файла не меняются"><Icon name="lock" :size="10" />sudo</span>
        <span class="tw:min-w-0 tw:truncate tw:text-muted tw:font-data tw:text-[11.5px]" :title="file.path">{{ file.path }}</span>
        <span class="tw:flex-1"></span>
        <button ref="actionsBtn" class="tw:flex-none tw:inline-flex tw:items-center tw:gap-5 tw:h-26" :class="{ primary: dirty }" title="Сохранить (Ctrl+S), сохранить под sudo, копия на этот ПК, резервная копия" @click="actionsOpen = !actionsOpen">Действия<Icon name="chevronDown" :size="12" /></button>
        <Popover v-model:open="actionsOpen" :anchor="actionsBtn" :width="230" class="tw:fixed tw:z-3000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
          <template #default="{ close: shut }">
            <button v-for="a in actions" :key="a.label" class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:disabled:opacity-45" :disabled="a.off" :title="a.hint" @click="shut(), a.run()">
              <Icon :name="a.icon" :size="12" class="tw:text-muted" /><span class="tw:flex-1">{{ a.label }}</span><span v-if="a.key" class="tw:text-muted tw:text-[11px]">Ctrl+S</span>
            </button>
          </template>
        </Popover>
        <button class="tw:flex-none tw:inline-flex tw:p-5 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-text" title="Закрыть (Esc)" @click="close"><Icon name="x" :size="14" /></button>
      </header>
      <div class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r2 tw:overflow-hidden">
        <CodeArea v-model="file.text" :lang="file.lang" :extensions="file.ends === 'mixed' ? KEEP_ENDS : undefined" fill :min-height="200" :run="() => save()" />
      </div>
      <footer v-if="file.error || file.note" class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:min-w-0 tw:text-[12px]">
        <span v-if="file.error" class="tw:min-w-0 tw:truncate tw:text-down-fg" :title="file.error">{{ file.error }}</span>
        <button v-if="file.conflict" class="tw:flex-none tw:h-24" :disabled="file.busy" @click="save({ sudo: file.conflict.sudo, force: true })">Перезаписать</button>
        <span v-else-if="file.note" class="tw:min-w-0 tw:truncate tw:text-up-fg" :title="file.note">{{ file.note }}</span>
      </footer>
    </section>
  </div>
</template>
