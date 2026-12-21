<script setup lang="ts">
/**
 * A chat's document (the panel's chats live in no note): the note its agent writes results and the project's
 * description into — opened by a click; given, made or taken away in its menu. Given, the note gets the chat's link
 * (both ways). No document — a note open in the notebook is the agent's only while the person is there.
 */
import { computed, ref } from 'vue'
import type { ChatRoom } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { files, loadTree } from '@nb/workspace/vaultTreeStore'
import { openNote, noteTitle } from '@renderer/lib/mentions'
import { docOf, setRoomDoc } from '@renderer/lib/agent/roomDocs'
import { withChatLine } from '@shared/agent/chatDoc'

const props = defineProps<{ room: ChatRoom; chip: string; item: string }>()
const emit = defineEmits<{ say: [text: string] }>()
const say = (e: unknown) => emit('say', e instanceof Error ? e.message : String(e))

/** Its document while it is there (deleted or moved — none). */
const doc = computed(() => {
  const d = docOf(props.room.id)
  return d && files.value.includes(d) ? d : undefined
})
const btn = ref<HTMLElement>()
const open = ref(false)
const picking = ref('')
async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value && !files.value.length) await loadTree().catch(say)
}
async function give(path: string | undefined): Promise<void> {
  open.value = false
  try {
    await setRoomDoc(props.room, path)
  } catch (e) {
    say(e)
  }
}
/** A note picked by its path or name. */
function pick(v: string): void {
  const want = v.trim().replace(/\.md$/i, '').toLowerCase()
  const path = files.value.find((f) => f.replace(/\.md$/i, '').toLowerCase() === want) ?? files.value.find((f) => noteTitle(f).toLowerCase() === want)
  picking.value = ''
  if (path) void give(path)
  else say(`Заметки «${v}» нет`)
}
/** A new note for the chat: named as the chat, its link in it; opened. */
async function make(): Promise<void> {
  open.value = false
  try {
    const path = await window.qa.vaultCreate('', 'note', props.room.title, withChatLine(`# ${props.room.title}\n`, props.room))
    await loadTree()
    await setRoomDoc(props.room, path)
    await openNote(path)
  } catch (e) {
    say(e)
  }
}
</script>

<template>
  <span ref="btn" class="tw:inline-flex tw:flex-none">
    <button :class="[chip, { on: !!doc }]" :title="doc ? `Документ чата: ${doc}\nИИ пишет итоги и описание сюда · щелчок — меню` : 'Дать чату документ в блокноте — описание проекта и итоги работы'" @click="toggle">
      <Icon name="note" :size="11" /><span v-if="doc" class="tw:min-w-0 tw:truncate tw:@max-[420px]:hidden">{{ noteTitle(doc) }}</span>
    </button>
  </span>
  <Popover v-model:open="open" :anchor="btn" :width="280" class="tw:fixed tw:z-5000 tw:p-5 tw:rounded-[4px] tw:border tw:border-white/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)] tw:flex tw:flex-col" @pointerdown.stop>
    <button v-if="doc" :class="item" @click="(open = false), void openNote(doc)"><Icon name="note" :size="13" />Открыть документ</button>
    <button :class="item" @click="make"><Icon name="filePlus" :size="13" />Создать документ чата</button>
    <div class="tw:px-6 tw:py-4"><SuggestInput v-model="picking" :options="files" placeholder="Привязать заметку…" @commit="pick" @cancel="open = false" /></div>
    <template v-if="doc">
      <div class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-white/8"></div>
      <button :class="item" @click="give(undefined)"><Icon name="x" :size="13" />Отвязать документ</button>
    </template>
  </Popover>
</template>
