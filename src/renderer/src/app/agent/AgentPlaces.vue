<script setup lang="ts">
/**
 * The panel's places: folders of the computer kept at hand (projects, documents). Each opens as a tree; its row starts
 * a chat in it (the agent reads there), opens it in Explorer, unpins it; any entry drags its path into a message.
 * Folded to its head when not wanted (kept so).
 */
import { placeName } from '@shared/agent/places'
import Icon from '@renderer/components/Icon.vue'
import { newOwnChat } from '@renderer/lib/ownChats'
import { places, setPlacePinned, setRoomPlaces } from '@renderer/lib/agent/places'
import { markRoomSection } from '@renderer/lib/agent/roomSections'
import { storedRef } from '@renderer/lib/storedRef'
import PlaceNode from './PlaceNode.vue'
import { useAgentPanel } from './agentPanelContext'

const emit = defineEmits<{ say: [text: string] }>()
const p = useAgentPanel()
const folded = storedRef('qa.agent.places.folded', false)
const say = (e: unknown) => emit('say', e instanceof Error ? e.message : String(e))

async function add(): Promise<void> {
  try {
    const path = await window.qa.placePick()
    if (path) setPlacePinned(path, true)
    folded.value = false
  } catch (e) {
    say(e)
  }
}
/** A new chat of one's own in this folder: its agent reads there. */
async function chatIn(path: string): Promise<void> {
  try {
    const id = await newOwnChat()
    setRoomPlaces(id, [path])
    markRoomSection(id)
    p.show(id)
  } catch (e) {
    say(e)
  }
}
const openBySystem = (path: string) => void window.qa.placeOpen(path).catch(say)
const act = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <section class="tw:flex-none tw:flex tw:flex-col tw:min-h-0 tw:max-h-[42%] tw:border-t tw:border-border">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-4 tw:h-28 tw:px-8 tw:whitespace-nowrap">
      <button class="tw:flex tw:flex-1 tw:min-w-0 tw:items-center tw:gap-5 tw:h-22 tw:p-0 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em] tw:hover:text-text" :title="folded ? 'Показать места' : 'Свернуть места'" @click="folded = !folded">
        <Icon :name="folded ? 'chevronRight' : 'chevronDown'" :size="11" />Места
        <span v-if="folded && places.length" class="tw:font-normal tw:normal-case tw:tracking-normal">· {{ places.length }}</span>
      </button>
      <button :class="act" title="Добавить папку компьютера — проект, документы" @click="add"><Icon name="folderPlus" :size="13" /></button>
    </div>
    <div v-if="!folded" class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:px-6 tw:pb-8">
      <p v-if="!places.length" class="tw:m-0 tw:px-6 tw:py-4 tw:text-dim tw:text-[11.5px] tw:whitespace-normal">Папки проектов под рукой: чат в папке — ИИ читает её файлы; файл перетаскивается в сообщение.</p>
      <div v-for="path in places" :key="path" class="tw:group/place">
        <div class="tw:relative">
          <PlaceNode :path="path" :entry="{ name: placeName(path), dir: true }" :depth="0" @say="say" />
          <span class="tw:absolute tw:right-2 tw:top-1 tw:hidden tw:group-hover/place:flex tw:gap-1 tw:bg-bg">
            <button :class="act" title="Новый чат в этой папке — ИИ читает её файлы" @click.stop="chatIn(path)"><Icon name="chat" :size="12" /></button>
            <button :class="act" title="Открыть в проводнике" @click.stop="openBySystem(path)"><Icon name="external" :size="12" /></button>
            <button :class="act" title="Убрать из мест (папка не удаляется)" @click.stop="setPlacePinned(path, false)"><Icon name="x" :size="12" /></button>
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
