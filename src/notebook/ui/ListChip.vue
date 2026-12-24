<script setup lang="ts">
/**
 * One item of a list as a chip: a text — as it is; a link (Markdown, wiki, an address bare) — its label, opened by a
 * click (a note — in the notebook, the rest — as the app opens links); a chat's — under the chat's title now, and
 * put into the note by its button (`chat` listened to). `removable` — its cross takes it away.
 */
import { computed } from 'vue'
import { resolveWiki } from '@shared/vault'
import { parseChatLink } from '@shared/notebook/links'
import { listItemLink, type ListItemTarget } from '@shared/notebook/listItems'
import Icon from '@renderer/components/Icon.vue'
import { openUrl } from '@renderer/lib/links'
import { roomOf } from '@renderer/lib/chat'
import { files } from '../workspace/vaultTreeStore'
import { openNoteAt } from '../workspace/noteGoto'

const props = defineProps<{ item: string; removable?: boolean; withChat?: boolean }>()
const emit = defineEmits<{ remove: []; chat: [room: string, title: string] }>()

const link = computed(() => listItemLink(props.item))
const room = computed(() => (link.value && 'url' in link.value.to ? parseChatLink(link.value.to.url) : undefined))
const label = computed(() => (room.value && roomOf(room.value)?.title) || link.value?.label || props.item)
const hint = computed(() => (link.value ? ('url' in link.value.to ? link.value.to.url : `[[${link.value.to.wiki}]]`) : props.item))

/** A note — in the notebook (at its place, `[[Имя#место]]`); an address — as the app opens links. */
function openTarget(to: ListItemTarget): void {
  if ('url' in to) return openUrl(to.url)
  const path = resolveWiki(to.wiki, files.value)
  if (path) void openNoteAt(path, to.wiki.split('|')[0].split('#')[1])
  else window.alert(`Заметки нет: ${to.wiki}`)
}
const open = () => link.value && openTarget(link.value.to)
const icon = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-dim tw:hover:bg-wash/10 tw:hover:text-text'
</script>

<template>
  <span class="tw:inline-flex tw:items-center tw:gap-2 tw:min-w-0 tw:max-w-full tw:h-22 tw:pl-7 tw:rounded-full tw:text-[12px] tw:whitespace-nowrap" :class="[link ? 'tw:bg-accent/12' : 'tw:bg-panel-2', removable || (withChat && room) ? 'tw:pr-2' : 'tw:pr-7']">
    <button v-if="link" type="button" class="tw:min-w-0 tw:truncate tw:p-0 tw:border-0 tw:bg-transparent tw:text-accent-fg tw:hover:underline" :title="hint" data-link @click="open">{{ label }}</button>
    <span v-else class="tw:min-w-0 tw:truncate tw:text-text" :title="item">{{ item }}</span>
    <button v-if="withChat && room" type="button" class="nb-edit" :class="icon" title="Вставить этот чат в заметку — под свойствами (уже есть — перейти к нему)" @click="emit('chat', room, label)"><Icon name="chat" :size="10" /></button>
    <button v-if="removable" type="button" class="nb-edit" :class="icon" title="Убрать" @click="emit('remove')"><Icon name="x" :size="10" /></button>
  </span>
</template>
