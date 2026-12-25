<script setup lang="ts">
/** Settings · the AIs' work in the chats: what is shown of it, whether the models reason. A chat may set its own (its menu); applied at once. */
import { THINK_MODES, THINK_TITLES, WORK_SHOWN, WORK_SHOWN_TITLES } from '@shared/agent/workPrefs'
import { setWorkPref, workPrefs } from '../../../../lib/agent/workFeed'
import ChoiceButtons from '../../ChoiceButtons.vue'

const shown = WORK_SHOWN.map((id) => ({ id, title: WORK_SHOWN_TITLES[id] }))
const modes = THINK_MODES.map((id) => ({ id, title: THINK_TITLES[id] }))
</script>

<template>
  <section class="tw:bg-panel tw:border tw:border-border tw:rounded-[4px] tw:py-14 tw:px-18">
    <h3 class="tw:mt-0 tw:mb-8 tw:text-[11px] tw:font-data tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:text-text-2">Ход работы ИИ</h3>
    <div class="tw:flex tw:flex-col tw:gap-10 tw:text-[12px] tw:text-muted">
      <div class="tw:flex tw:flex-col tw:gap-4">
        Показывать в чатах
        <ChoiceButtons :model-value="workPrefs.show" :options="shown" @update:model-value="(v) => v && setWorkPref('show', v)" />
      </div>
      <div class="tw:flex tw:flex-col tw:gap-4">
        Рассуждения модели
        <ChoiceButtons :model-value="workPrefs.think" :options="modes" @update:model-value="(v) => v && setWorkPref('think', v)" />
      </div>
      <p class="tw:m-0">
        Показ токенов не тратит. «Включены» просит модель рассуждать и присылать текст рассуждений: если сама она этого не делает, ответы станут дороже. Некоторые модели рассуждают всегда и выключить это не дают.
        Рассуждения видны только вам. Свой выбор можно сделать в настройках чата, а JSON запроса — в профиле ИИ.
      </p>
    </div>
  </section>
</template>
