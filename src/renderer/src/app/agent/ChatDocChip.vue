<script setup lang="ts">
/**
 * A chat's documents (the panel's chats live in no note): the notes and folders of the notebook its agent works in —
 * listed in its menu (a note opened by a click, any taken away by its cross), more given by their path or name, a new
 * note made for the chat. A note given holds the chat's link in its properties (both ways: the link deleted there —
 * the note is the chat's no more). None — a note open in the notebook is the agent's only while the person is there.
 */
import { computed, onMounted, ref } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import { withChatDoc } from '@shared/agent/chatDoc'
import type { VaultNode } from '@shared/vault'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { files, loadTree, tree } from '@nb/workspace/vaultTreeStore'
import { openNote, noteTitle } from '@renderer/lib/mentions'
import { roomOf } from '@renderer/lib/chat'
import { bindDoc, bindFolder, boundOf, moveOldRoomDocs, unbindAll, unbindDoc, unbindFolder } from '@renderer/lib/agent/roomDocs'

const props = defineProps<{ room: ChatRoom; chip: string; item: string }>()
const emit = defineEmits<{ say: [text: string] }>()
const say = (e: unknown) => emit('say', e instanceof Error ? e.message : String(e))

onMounted(() => void moveOldRoomDocs((id) => roomOf(id)?.title ?? props.room.title).catch(say))

const bound = computed(() => boundOf(props.room.id))
/** The chat's notes: its home (the note it was made in) first, then the ones given to it. */
const notes = computed(() => [...(bound.value.home ? [bound.value.home] : []), ...bound.value.docs])
const count = computed(() => notes.value.length + bound.value.folders.length)
const folderName = (p: string) => p.split('/').pop() ?? p
/** The chip's word: the first note (or folder), «+N» for the rest. */
const label = computed(() => {
  const first = notes.value[0] ? noteTitle(notes.value[0]) : bound.value.folders[0] ? folderName(bound.value.folders[0]) : ''
  return count.value > 1 ? `${first} +${count.value - 1}` : first
})
const given = computed(() => bound.value.docs.length + bound.value.folders.length)

/** The vault's folders (a folder offered as `path/`). */
const folders = computed(() => {
  const out: string[] = []
  const walk = (ns: readonly VaultNode[]) => ns.forEach((n) => n.dir && (out.push(n.path), walk(n.children ?? [])))
  walk(tree.value)
  return out
})
const options = computed(() => [...folders.value.filter((f) => !bound.value.folders.includes(f)).map((f) => `${f}/`), ...files.value.filter((f) => /\.md$/i.test(f) && !notes.value.includes(f))])

const btn = ref<HTMLElement>()
const open = ref(false)
const picking = ref('')
async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value && !files.value.length) await loadTree().catch(say)
}
const act = (job: () => Promise<void> | void) => void Promise.resolve().then(job).catch(say)

/** A note or a folder picked by its path or name (a folder — written with `/` at its end, or its path). */
function pick(v: string): void {
  picking.value = ''
  const raw = v.trim().replace(/\/+$/, '')
  const want = raw.replace(/\.md$/i, '').toLowerCase()
  const folder = folders.value.find((f) => f.toLowerCase() === want)
  if (folder && (v.trim().endsWith('/') || !files.value.some((f) => f.replace(/\.md$/i, '').toLowerCase() === want))) return bindFolder(props.room.id, folder)
  const path = files.value.find((f) => f.replace(/\.md$/i, '').toLowerCase() === want) ?? files.value.find((f) => noteTitle(f).toLowerCase() === want)
  if (path) act(() => bindDoc(props.room, path))
  else say(`Нет заметки или папки «${v}»`)
}
/** A new note for the chat: named as the chat, its link in its properties; opened. */
function make(): void {
  open.value = false
  act(async () => {
    const path = await window.qa.vaultCreate('', 'note', props.room.title, withChatDoc(`# ${props.room.title}\n`, props.room))
    await loadTree()
    await openNote(path)
  })
}
const rowCls = 'tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-26 tw:pl-6 tw:pr-2 tw:rounded-r2 tw:text-[12.5px] tw:hover:bg-hover'
const xCls = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-dim tw:hover:bg-white/10 tw:hover:text-text'
</script>

<template>
  <span ref="btn" class="tw:inline-flex tw:flex-none">
    <button :class="[chip, { on: count > 0 }]" :title="count ? `Документы чата: ${[...bound.docs, ...bound.folders.map((f) => `${f}/`)].join(', ')}\nИИ работает в них · щелчок — меню` : 'Дать чату документы из Блокнота — заметки или папку проекта'" @click="toggle">
      <Icon name="note" :size="11" /><span v-if="count" class="tw:min-w-0 tw:truncate tw:@max-[420px]:hidden">{{ label }}</span>
    </button>
  </span>
  <Popover v-model:open="open" :anchor="btn" :width="300" class="tw:fixed tw:z-5000 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
    <template v-if="count">
      <div class="tw:px-6 tw:pt-2 tw:pb-4 tw:text-dim tw:text-[11px]">Документы чата</div>
      <div v-if="bound.home" :class="rowCls" :title="`${bound.home} — чат создан в этой заметке: ИИ работает в ней, откуда бы ни писали`">
        <button class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0 tw:p-0 tw:border-0 tw:bg-transparent tw:text-text tw:text-left" @click="(open = false), act(() => openNote(bound.home!))"><Icon name="chat" :size="13" class="tw:flex-none" /><span class="tw:truncate">{{ noteTitle(bound.home) }}</span></button>
        <span class="tw:flex-none tw:pr-4 tw:text-dim tw:text-[11px]">чат здесь</span>
      </div>
      <div v-for="d in bound.docs" :key="d" :class="rowCls" :title="d">
        <button class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0 tw:p-0 tw:border-0 tw:bg-transparent tw:text-text tw:text-left" @click="(open = false), act(() => openNote(d))"><Icon name="note" :size="13" class="tw:flex-none" /><span class="tw:truncate">{{ noteTitle(d) }}</span></button>
        <button :class="xCls" title="Отвязать заметку (ссылка на чат уйдёт из её свойств)" @click="act(() => unbindDoc(room.id, d))"><Icon name="x" :size="11" /></button>
      </div>
      <div v-for="f in bound.folders" :key="f" :class="rowCls" :title="`${f}/ — все её заметки`">
        <Icon name="folder" :size="13" class="tw:flex-none" /><span class="tw:flex-1 tw:min-w-0 tw:truncate">{{ folderName(f) }}</span>
        <button :class="xCls" title="Отвязать папку" @click="unbindFolder(room.id, f)"><Icon name="x" :size="11" /></button>
      </div>
      <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
    </template>
    <button :class="item" @click="make"><Icon name="filePlus" :size="13" />Создать документ чата</button>
    <div class="tw:px-6 tw:py-4"><SuggestInput v-model="picking" :options="options" placeholder="Привязать заметку или папку…" @commit="pick" @cancel="open = false" /></div>
    <button v-if="given > 1" :class="item" @click="(open = false), act(() => unbindAll(room.id))"><Icon name="x" :size="13" />Отвязать всё</button>
  </Popover>
</template>
