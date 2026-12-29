<script setup lang="ts">
/**
 * A voice message in the place of a chat's input: while recorded — its time and level, «Стоп»; then held — listened to,
 * dropped, made words (into the input, or sent as text), or sent as it is.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { clockSec } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import MenuButton from '@renderer/components/MenuButton.vue'
import { canTranscribe } from '@renderer/lib/voiceReady'
import type { VoiceRecord } from './useVoiceRecord'

const props = defineProps<{ voice: VoiceRecord; sending: boolean }>()
const emit = defineEmits<{ send: []; sendWords: []; toInput: [] }>()
const { recording, sec, level, recorded, reading, finish, drop } = props.voice

// ---------- listening to it ----------
const audio = ref<HTMLAudioElement>()
const url = ref<string>()
const playing = ref(false)
const at = ref(0)
const release = (): void => void (url.value && URL.revokeObjectURL(url.value))
watch(
  recorded,
  (r) => {
    release()
    url.value = r && URL.createObjectURL(r.blob)
    playing.value = false
    at.value = 0
  },
  { immediate: true },
)
onBeforeUnmount(release)
const part = computed(() => (recorded.value ? Math.min(1, at.value / recorded.value.sec) : 0))
const play = (): unknown => (playing.value ? audio.value?.pause() : audio.value?.play().catch(() => undefined))

const busy = computed(() => props.sending || reading.value)
const wordsTitle = computed(() => (reading.value ? 'Расшифровывается…' : canTranscribe.value ? 'Расшифровать' : 'Для расшифровки скачайте модель: Настройки → «Голос»'))
const wordsMenu = [
  { label: 'Расшифровать и отправить', icon: 'send', run: () => emit('sendWords') },
  { label: 'Расшифровать в поле ввода', icon: 'pencil', run: () => emit('toInput') },
]
const ROUND = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:disabled:opacity-50'
const MAIN = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full tw:hover:enabled:brightness-110 tw:disabled:opacity-50'
</script>

<template>
  <div class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0">
    <div v-if="recording" class="tw:flex tw:flex-1 tw:items-center tw:gap-10 tw:min-w-0 tw:h-36 tw:px-14 tw:rounded-[18px] tw:bg-panel-3">
      <span class="tw:w-10 tw:h-10 tw:flex-none tw:rounded-full tw:bg-down tw:animate-pulse"></span>
      <span class="tw:font-data tw:text-[13px] tw:text-text">{{ clockSec(sec) }}</span>
      <span class="tw:flex-1 tw:h-4 tw:rounded-full tw:bg-text/10 tw:overflow-hidden"><span class="tw:block tw:h-full tw:bg-accent tw:transition-[width]" :style="{ width: `${Math.round(level * 100)}%` }"></span></span>
      <button class="tw:h-26 tw:py-0 tw:px-10 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:text-[12px] tw:hover:bg-hover tw:hover:text-text" title="Не записывать (Esc)" @click="drop">Отмена</button>
    </div>
    <div v-else-if="recorded" class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0 tw:h-36 tw:px-6 tw:rounded-[18px] tw:bg-panel-3">
      <button :class="ROUND" title="Удалить запись" aria-label="Удалить запись" :disabled="busy" @click="drop"><Icon name="trash" :size="13" /></button>
      <button :class="ROUND" :title="playing ? 'Пауза' : 'Прослушать'" :aria-label="playing ? 'Пауза' : 'Прослушать'" @click="play"><Icon :name="playing ? 'pause' : 'play'" :size="13" /></button>
      <span class="tw:flex-1 tw:min-w-0 tw:h-4 tw:rounded-full tw:bg-text/10 tw:overflow-hidden"><span class="tw:block tw:h-full tw:bg-accent" :style="{ width: `${part * 100}%` }"></span></span>
      <span class="tw:flex-none tw:font-data tw:text-[12px] tw:text-muted">{{ clockSec(playing || at ? at : recorded.sec) }}</span>
      <MenuButton :icon="reading ? 'clock' : 'captions'" :title="wordsTitle" :items="wordsMenu" :disabled="busy || !canTranscribe" :width="230" />
      <audio ref="audio" :src="url" class="tw:hidden" @play="playing = true" @pause="playing = false" @ended="(playing = false), (at = 0)" @timeupdate="at = audio?.currentTime ?? 0"></audio>
    </div>
    <button v-if="recording" :class="[MAIN, 'tw:bg-down tw:text-on-down']" title="Закончить запись" aria-label="Закончить запись" @click="finish"><Icon name="stop" :size="15" /></button>
    <button v-else :class="[MAIN, 'tw:bg-accent tw:text-on-accent-btn']" title="Отправить голосовым" aria-label="Отправить голосовым" :disabled="busy" @click="emit('send')"><Icon name="send" :size="15" /></button>
  </div>
</template>
