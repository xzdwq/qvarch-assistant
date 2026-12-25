<script setup lang="ts">
/** A chat's own settings of its AIs' work (in its settings menu): what is shown of it, whether the models reason; not set — as for all chats. */
import { computed } from 'vue'
import { isThinkMode, isWorkShown, THINK_MODES, THINK_TITLES, WORK_SHOWN, WORK_SHOWN_TITLES } from '@shared/agent/workPrefs'
import { roomWorkPrefs, setRoomWorkPref, workPrefs } from '@renderer/lib/agent/workFeed'

const props = defineProps<{ room: string }>()
const own = computed(() => roomWorkPrefs(props.room))
const valueOf = (e: Event) => (e.target as HTMLSelectElement).value
/** «As for all» is no value of the setting: anything not one of them takes the chat's own away. */
const setShow = (v: string) => setRoomWorkPref(props.room, 'show', isWorkShown(v) ? v : undefined)
const setThink = (v: string) => setRoomWorkPref(props.room, 'think', isThinkMode(v) ? v : undefined)
const row = 'tw:flex tw:flex-col tw:gap-3 tw:px-4 tw:py-3 tw:text-muted tw:text-[11.5px]'
</script>

<template>
  <label :class="row" title="Что видно вам из работы ИИ в этом чате. Токенов не тратит">
    Ход работы ИИ
    <select :value="own.show ?? ''" @change="(e) => setShow(valueOf(e))">
      <option value="">Как в общих ({{ WORK_SHOWN_TITLES[workPrefs.show].toLowerCase() }})</option>
      <option v-for="v in WORK_SHOWN" :key="v" :value="v">{{ WORK_SHOWN_TITLES[v] }}</option>
    </select>
  </label>
  <label :class="row" title="Действует со следующего хода и важнее выбора в профиле ИИ. «Включены» может стоить дороже">
    Рассуждения модели
    <select :value="own.think ?? ''" @change="(e) => setThink(valueOf(e))">
      <option value="">Как в профиле ИИ или в общих</option>
      <option v-for="v in THINK_MODES" :key="v" :value="v">{{ THINK_TITLES[v] }}</option>
    </select>
  </label>
</template>
