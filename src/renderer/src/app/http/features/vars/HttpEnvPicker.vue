<script setup lang="ts">
/** The environment the requests run in: picked from a list; its variables — opened from here too. */
import { computed, ref } from 'vue'
import { addEnv, envOf } from '@shared/httpEnv'
import Icon from '../../../../components/Icon.vue'
import Popover from '../../../../components/Popover.vue'
import { useHttpView } from '../../httpViewContext'
import { ICON_BTN, MENU, MENU_ROW } from '../../httpLook'

const { collection, side } = useHttpView()
const { doc } = collection
const { varsOf } = side
const varsOpen = side.pageOpen('vars')
const open = ref(false)
const btn = ref<HTMLElement>()
const current = computed(() => envOf(doc))
const width = (el: HTMLElement) => Math.max(220, el.offsetWidth)
function pick(id: string | undefined): void {
  doc.env = id
  varsOf.value = id
  open.value = false
}
function create(): void {
  varsOf.value = addEnv(doc).id
  varsOpen.value = true
  open.value = false
}
</script>

<template>
  <button ref="btn" class="tw:flex-1 tw:min-w-0 tw:inline-flex tw:items-center tw:gap-6 tw:h-26 tw:py-0 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-transparent tw:text-[12px] tw:text-text-2 tw:hover:bg-hover tw:[&.on]:text-text-hi" :class="{ on: current }" :title="current ? `Окружение «${current.name}»: его значения важнее общих` : 'Окружение не выбрано: действуют только общие переменные'" @click="open = !open">
    <Icon :name="current?.protected ? 'lock' : 'layers'" :size="13" class="tw:flex-none" :class="{ 'tw:text-warn': current?.protected }" /><span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-left">{{ current?.name ?? 'Без окружения' }}</span><Icon name="chevronDown" :size="11" class="tw:flex-none" />
  </button>
  <button :class="[ICON_BTN, { on: varsOpen }]" title="Переменные {{…}}: общие и по окружениям" @click="((varsOpen = !varsOpen), (varsOf = doc.env))"><b class="vb tw:font-data tw:text-[11px]">{x}</b></button>
  <Popover v-model:open="open" :anchor="btn" :width="width" align-left :chrome="0" :class="MENU">
    <button :class="[MENU_ROW, { cur: !current }]" @click="pick(undefined)"><Icon name="check" :size="12" :class="{ 'tw:invisible': current }" />Без окружения</button>
    <button v-for="e in doc.envs ?? []" :key="e.id" :class="[MENU_ROW, { cur: e === current }]" @click="pick(e.id)"><Icon name="check" :size="12" :class="{ 'tw:invisible': e !== current }" /><span class="tw:flex-1 tw:truncate">{{ e.name }}</span><Icon v-if="e.protected" name="lock" :size="11" class="tw:text-warn" /></button>
    <div class="tw:flex-none tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
    <button :class="MENU_ROW" @click="create"><Icon name="plus" :size="12" />Новое окружение</button>
    <button :class="MENU_ROW" @click="((varsOpen = true), (varsOf = doc.env), (open = false))"><Icon name="pencil" :size="12" />Переменные…</button>
  </Popover>
</template>
