<script setup lang="ts">
import { VIEW_TAB } from '@renderer/lib/tabLook'
/** The variables: the common ones and each environment's own, a tab each; an environment made, named, copied, removed. */
import { computed } from 'vue'
import { addEnv, envById, removeEnv } from '@shared/httpEnv'
import Icon from '../../../../components/Icon.vue'
import KvEditor from '../../../../components/KvEditor.vue'
import { useHttpView } from '../../httpViewContext'
import { CODE, HINT, ICON_BTN, TAB, TAB_COUNT } from '../../httpLook'

const { collection, side } = useHttpView()
const { doc } = collection
const { sideHidden, varsOf } = side
const varsOpen = side.pageOpen('vars')
/** «{{имя}}» as text (a mustache inside a mustache would close it). */
const VAR = '{{имя}}'
const env = computed(() => envById(doc, varsOf.value))
const rows = computed(() => env.value?.vars ?? doc.vars)
const count = (vars: typeof doc.vars) => vars.filter((v) => v.on && v.key).length
/** The rows ticked (filled ones): what «Очистить» takes away at once. */
const checked = computed(() => rows.value.filter((v) => v.on && (v.key || v.value)))
function clearChecked(): void {
  const gone = new Set(checked.value)
  if (!gone.size || !confirm(`Удалить отмеченные переменные (${gone.size})? Секреты удалятся тоже.`)) return
  for (let i = rows.value.length - 1; i >= 0; i--) if (gone.has(rows.value[i])) rows.value.splice(i, 1)
}
function create(copy = false): void {
  const from = copy ? env.value : undefined
  const made = addEnv(doc, from)
  // (a copy of a protected stand is the same stand)
  if (from?.protected) made.protected = true
  varsOf.value = made.id
}
function remove(): void {
  const e = env.value
  if (!e || !confirm(`Удалить окружение «${e.name}» с его переменными?`)) return
  removeEnv(doc, e.id)
  varsOf.value = undefined
}
</script>

<template>
  <section class="main tw:flex tw:flex-col tw:min-h-0 tw:min-w-0 tw:pt-10 tw:pr-14 tw:pb-12 tw:pl-14 tw:gap-8">
    <div class="tw:flex tw:items-center tw:gap-8 tw:whitespace-nowrap">
      <button v-if="sideHidden" :class="ICON_BTN" title="Показать панель запросов" @click="sideHidden = false"><Icon name="sidebar" :size="14" /></button>
      <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-[14px] tw:font-semibold tw:text-text-hi">Переменные</span>
      <button :class="ICON_BTN" title="Закрыть" @click="varsOpen = false"><Icon name="x" :size="14" /></button>
    </div>
    <div class="tw:flex tw:items-end tw:border-b tw:border-b-border">
      <div class="tw:flex tw:min-w-0 tw:overflow-x-auto tw:overflow-y-hidden tw:[scrollbar-width:none]">
        <button :class="[TAB, VIEW_TAB, { on: !env }]" @click="varsOf = undefined">Общие<i v-if="count(doc.vars)" :class="TAB_COUNT">{{ count(doc.vars) }}</i></button>
        <button v-for="e in doc.envs ?? []" :key="e.id" :class="[TAB, VIEW_TAB, { on: env === e }]" @click="varsOf = e.id"><Icon v-if="doc.env === e.id" name="check" :size="11" /><Icon v-if="e.protected" name="lock" :size="11" class="tw:text-warn" />{{ e.name }}<i v-if="count(e.vars)" :class="TAB_COUNT">{{ count(e.vars) }}</i></button>
      </div>
      <button :class="ICON_BTN" title="Новое окружение" @click="create()"><Icon name="plus" :size="14" /></button>
    </div>
    <div class="tw:flex tw:items-center tw:gap-6 tw:h-28 tw:whitespace-nowrap">
      <template v-if="env">
        <input v-model="env.name" class="tw:flex-1 tw:min-w-0 tw:max-w-360 tw:h-26 tw:text-[12.5px]" spellcheck="false" title="Название окружения" />
        <button :class="[ICON_BTN, { on: doc.env === env.id }]" :title="doc.env === env.id ? 'Запросы идут в этом окружении' : 'Выбрать это окружение для запросов'" @click="doc.env = env.id"><Icon name="check" :size="14" /></button>
        <button :class="[ICON_BTN, { on: env.protected }]" :title="env.protected ? 'Защищено: изменяющие запросы (POST, PUT, PATCH, DELETE) — только с вашим подтверждением отсюда. Нажмите, чтобы снять' : 'Защитить (боевой стенд): перед изменяющими запросами — подтверждение; заметки и ИИ их не отправят'" @click="env.protected = !env.protected || undefined"><Icon :name="env.protected ? 'lock' : 'lockOpen'" :size="13" /></button>
        <button :class="ICON_BTN" title="Копия окружения" @click="create(true)"><Icon name="copy" :size="13" /></button>
        <button :class="ICON_BTN" title="Удалить окружение" @click="remove"><Icon name="trash" :size="13" /></button>
      </template>
      <span class="tw:flex-1"></span>
      <button :class="ICON_BTN" :disabled="!checked.length" :title="`Удалить отмеченные галочкой переменные (${checked.length})`" @click="clearChecked"><Icon name="eraser" :size="13" /></button>
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto">
      <KvEditor :key="env?.id ?? 'common'" :rows="rows" key-hint="имя" value-hint="значение" secrets />
      <p :class="HINT"><code :class="CODE">{{ VAR }}</code> работает в адресе, параметрах, заголовках, теле и авторизации. Значение окружения важнее общего; выключенная строка не действует.</p>
      <p :class="HINT">Скрипт (<code :class="CODE">qa.set</code>) пишет в окружение, если имя в нём есть, иначе — в общие. Замок — секрет: скрыт и хранится зашифрованным.</p>
    </div>
  </section>
</template>
