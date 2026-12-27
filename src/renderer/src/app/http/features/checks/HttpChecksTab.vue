<script setup lang="ts">
/** The request's checks without code: what of the answer, how it is compared, with what. */
import type { HttpRequest } from '@shared/http'
import { HTTP_CHECK_OP, HTTP_CHECK_WHAT, HTTP_CHECK_WHATS, newCheck, setCheckWhat, type HttpCheck, type HttpCheckWhat } from '@shared/httpChecks'
import Icon from '../../../../components/Icon.vue'
import MenuButton from '../../../../components/MenuButton.vue'
import { CODE, HINT, ICON_BTN } from '../../httpLook'

const props = defineProps<{ req: HttpRequest }>()
const add = (what: HttpCheckWhat) => void (props.req.checks ??= []).push(newCheck(what))
const ADD = HTTP_CHECK_WHATS.map((what) => ({ label: HTTP_CHECK_WHAT[what].label, run: () => add(what) }))
const pickWhat = (c: HttpCheck, e: Event) => setCheckWhat(c, (e.target as HTMLSelectElement).value as HttpCheckWhat)
const FIELD = 'tw:min-w-0 tw:h-26 tw:py-0 tw:px-6 tw:text-[12px]'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6">
    <div v-for="(c, i) in req.checks ?? []" :key="i" class="tw:flex tw:items-center tw:gap-6" :class="{ 'tw:opacity-50': !c.on }">
      <input v-model="c.on" type="checkbox" class="tw:flex-none" title="Проверять" />
      <select :value="c.what" :class="FIELD" class="tw:flex-none tw:w-110" title="Что проверить" @change="pickWhat(c, $event)">
        <option v-for="w in HTTP_CHECK_WHATS" :key="w" :value="w">{{ HTTP_CHECK_WHAT[w].label }}</option>
      </select>
      <input v-if="HTTP_CHECK_WHAT[c.what].path" v-model="c.path" :class="FIELD" class="tw:flex-1 tw:font-data" :placeholder="HTTP_CHECK_WHAT[c.what].path" spellcheck="false" autocomplete="off" />
      <select v-model="c.op" :class="FIELD" class="tw:flex-none tw:w-150" title="Как сравнить">
        <option v-for="o in HTTP_CHECK_WHAT[c.what].ops" :key="o" :value="o">{{ HTTP_CHECK_OP[o].label }}</option>
      </select>
      <input v-if="HTTP_CHECK_OP[c.op].needsValue" v-model="c.value" :class="FIELD" class="tw:flex-1 tw:font-data" :placeholder="HTTP_CHECK_WHAT[c.what].valueHint" spellcheck="false" autocomplete="off" />
      <button :class="ICON_BTN" title="Удалить проверку" @click="req.checks?.splice(i, 1)"><Icon name="x" :size="12" /></button>
    </div>
    <div><MenuButton icon="plus" label="Проверка" title="Добавить проверку ответа" :items="ADD" :width="180" /></div>
    <p :class="HINT">Выполняются сразу после ответа, до скриптов обработки. Путь к полю — <code :class="CODE">data.items[0].id</code>, длина списка — <code :class="CODE">data.items.length</code>. Чтобы цепочка останавливалась на непрошедшей проверке, отметьте это у папки в «Остановить на».</p>
  </div>
</template>
