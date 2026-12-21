<script setup lang="ts">
/**
 * A panel chat's documents over its talk: read, scrolled and edited in place (the notebook's own editor and document —
 * the same text wherever it is open: here, in the notebook, by the agent). Its tabs: the notes given to the chat, the
 * given folders' notes, the notes they link to; a link clicked opens here too. Folded to its line, or its height
 * dragged — kept. A given folder gone (deleted, moved) — said, to be taken away.
 */
import { computed, onMounted, ref, watch } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import { chatDocTabs, DOC_TAB_HINTS, DOC_TAB_ICONS, type DocTab } from '@shared/agent/chatDocTabs'
import { resolveWiki } from '@shared/vault'
import Icon from '@renderer/components/Icon.vue'
import MdEditor from '@renderer/components/MdEditor.vue'
import { storedRef } from '@renderer/lib/storedRef'
import { appZoom } from '@renderer/lib/appZoom'
import { openNote } from '@renderer/lib/mentions'
import { boundOf, lostFoldersOf, unbindFolder } from '@renderer/lib/agent/roomDocs'
import { files, loadTree } from '@nb/workspace/vaultTreeStore'
import { doc, docs, reloadDoc, setText } from '@nb/workspace/noteDocs'
import { readonlyPath } from '@nb/workspace/sharedDocs'
import ChatDocInfo from './ChatDocInfo.vue'

const props = defineProps<{ room: ChatRoom }>()
const emit = defineEmits<{ say: [text: string] }>()

/** Its height's bounds, px (the talk keeps the rest). */
const HEIGHT = { min: 90, def: 260, max: 900 } as const
const open = storedRef('qa.agent.docPane.open', true)
const height = storedRef<number>('qa.agent.docPane.height', HEIGHT.def)

onMounted(() => void (files.value.length || loadTree().catch((e: unknown) => emit('say', e instanceof Error ? e.message : String(e)))))
/** What the chat is given; a given folder gone — said so. */
const bound = computed(() => boundOf(props.room.id))
const lost = computed(() => lostFoldersOf(props.room.id))
/** Notes opened here by a link that are not among the tabs (kept while the chat is shown). */
const visited = ref<string[]>([])
const current = ref<string>()

const tabs = computed<DocTab[]>(() => {
  const base = chatDocTabs(bound.value, files.value, (p) => docs.get(p)?.text ?? '')
  if (!base.length) return []
  return [...base, ...visited.value.filter((p) => !base.some((t) => t.path === p)).map((path) => ({ path, kind: 'link' as const }))]
})
const active = computed(() => (current.value && tabs.value.some((t) => t.path === current.value) ? current.value : tabs.value[0]?.path))
// (a note asked for is read from disk the first time — the store keeps it for every editor; the given notes — for
// the notes they link to)
watch([active, () => [bound.value.home, ...bound.value.docs].join('\n')], ([a]) => [a, bound.value.home, ...bound.value.docs].forEach((p) => p && doc(p)), { immediate: true })
const shown = computed(() => (active.value ? docs.get(active.value) : undefined))
const tabName = (p: string) => (p.split('/').pop() ?? p).replace(/\.md$/i, '')

/** A link clicked in the text: a note — opened here as a tab; not a note of the vault — said so. */
function onWiki(target: string): void {
  const path = resolveWiki(target, files.value)
  if (!path) return emit('say', `Заметки «${target}» нет`)
  if (!tabs.value.some((t) => t.path === path)) visited.value = [...visited.value, path]
  current.value = path
}
const openInNotebook = () => active.value && void openNote(active.value).catch((e: unknown) => emit('say', e instanceof Error ? e.message : String(e)))

// ---------- its height: the line under it dragged (the window's scale taken into account) ----------
function onGrip(e: PointerEvent): void {
  const y0 = e.clientY
  const h0 = height.value
  const scale = appZoom.value / 100
  const move = (m: PointerEvent) => (height.value = Math.round(Math.min(HEIGHT.max, Math.max(HEIGHT.min, h0 + (m.clientY - y0) / scale))))
  const up = () => (window.removeEventListener('pointermove', move), window.removeEventListener('pointerup', up))
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

const btn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg'
const tab = 'tw:inline-flex tw:flex-none tw:items-center tw:gap-4 tw:max-w-150 tw:h-24 tw:px-7 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg'
</script>

<template>
  <!-- a given folder gone: said, with a way out -->
  <div v-for="f in lost" :key="f" class="tw:flex-none tw:flex tw:items-center tw:gap-8 tw:mb-6 tw:px-8 tw:h-30 tw:rounded-r2 tw:bg-white/5 tw:text-muted tw:text-[12px] tw:whitespace-nowrap">
    <Icon name="folder" :size="12" /><span class="tw:min-w-0 tw:truncate">Папки «{{ f }}» больше нет</span>
    <span class="tw:flex-1"></span>
    <button class="tw:h-22 tw:px-8 tw:rounded-full" @click="unbindFolder(room.id, f)">Отвязать</button>
  </div>
  <section v-if="tabs.length" class="tw:@container tw:flex-none tw:flex tw:flex-col tw:min-h-0 tw:mb-6 tw:border tw:border-border tw:rounded-r3 tw:bg-panel tw:overflow-hidden">
    <!-- one line: fold, the tabs (scrolled sideways when many), facts, the notebook -->
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-2 tw:h-30 tw:px-4 tw:border-b tw:border-border tw:whitespace-nowrap" :class="{ 'tw:border-b-0': !open }">
      <button :class="btn" :title="open ? 'Свернуть документ' : 'Показать документ'" @click="open = !open"><Icon :name="open ? 'chevronDown' : 'chevronRight'" :size="13" /></button>
      <div class="tw:flex-1 tw:min-w-0 tw:flex tw:items-center tw:gap-2 tw:overflow-x-auto tw:[scrollbar-width:none]">
        <button v-for="t in tabs" :key="t.path" :class="[tab, { on: t.path === active }]" :title="`${t.path} · ${DOC_TAB_HINTS[t.kind]}`" @click="(current = t.path), (open = true)">
          <Icon :name="DOC_TAB_ICONS[t.kind]" :size="11" class="tw:flex-none" />
          <span class="tw:min-w-0 tw:truncate" :class="{ 'tw:@max-[300px]:hidden': t.path !== active }">{{ tabName(t.path) }}</span>
        </button>
      </div>
      <ChatDocInfo v-if="active" :path="active" :btn="btn" @open="openInNotebook" />
      <button :class="btn" title="Открыть в Блокноте" @click="openInNotebook"><Icon name="external" :size="12" /></button>
    </div>
    <template v-if="open && active">
      <div class="tw:overflow-y-auto tw:text-[13px]" :style="{ height: `${height}px` }">
        <div v-if="shown?.error && !shown.loaded" class="tw:flex tw:items-center tw:gap-8 tw:p-10 tw:text-down-fg tw:text-[12px]">
          Не удалось прочитать: {{ shown.error }}
          <button class="tw:h-24 tw:px-8 tw:rounded-full" @click="reloadDoc(active)">Повторить</button>
        </div>
        <p v-else-if="!shown?.loaded" class="tw:m-0 tw:p-10 tw:text-dim tw:text-[12px]">Загружается…</p>
        <MdEditor v-else :key="active" :text="shown.text" :path="active" :readonly="readonlyPath(active)" @change="(t) => setText(active!, t)" @wiki="onWiki" @warn="(t) => emit('say', t)" />
      </div>
      <div class="tw:group/hgrip tw:flex-none tw:flex tw:items-center tw:justify-center tw:h-7 tw:cursor-ns-resize tw:select-none tw:touch-none" title="Потяните — выше или ниже" @pointerdown.prevent="onGrip">
        <span class="tw:w-36 tw:h-3 tw:rounded-[2px] tw:bg-border-2 tw:opacity-60 tw:group-hover/hgrip:opacity-100 tw:group-hover/hgrip:bg-accent"></span>
      </div>
    </template>
  </section>
</template>
