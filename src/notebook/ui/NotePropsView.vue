<script setup lang="ts">
/**
 * A note's properties as a panel (editor/frontMatter draws it in place of the YAML), a component like the others:
 * its head folds it (remembered per note); a row each — its type (a click — another type), its name (renamed in
 * place), its value; «Свойство» — a new one (the names the other notes use offered); «YAML» — the text itself.
 */
import { ref } from 'vue'
import { PROP_TYPE_INFO, PROP_TYPES, propAs, type NoteProp, type PropType, type PropValue } from '@shared/notebook/noteProps'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { useFold } from '@renderer/lib/foldState'
import FoldHead from './FoldHead.vue'
import PropValueInput from './PropValueInput.vue'
import { propKeys } from '../workspace/notePropsIndex'

const props = defineProps<{ props: NoteProp[]; notePath: string }>()
const emit = defineEmits<{ set: [key: string, value: PropValue | undefined]; rename: [from: string, to: string]; raw: [] }>()
const open = useFold(() => `props:${props.notePath}`, true)
const fold = { get open() { return open.value }, set: (on: boolean) => void (open.value = on) }

// ---------- a property's type ----------
const typeOf = ref<NoteProp>()
const typeBtn = ref<HTMLElement>()
const typeOpen = ref(false)
function pickType(p: NoteProp, e: MouseEvent): void {
  const same = typeOpen.value && typeOf.value?.key === p.key
  typeOf.value = p
  typeBtn.value = e.currentTarget as HTMLElement
  typeOpen.value = !same
}
function setType(t: PropType): void {
  typeOpen.value = false
  const p = typeOf.value
  if (p && p.type !== t) emit('set', p.key, propAs(t, p.value))
}

// ---------- a name ----------
function rename(p: NoteProp, e: Event): void {
  const to = (e.target as HTMLInputElement).value.trim()
  if (to && to !== p.key) emit('rename', p.key, to)
  else (e.target as HTMLInputElement).value = p.key
}

// ---------- a new property ----------
const adding = ref(false)
const newKey = ref('')
const taken = (k: string) => props.props.some((p) => p.key === k)
function add(k = newKey.value): void {
  const key = k.trim()
  adding.value = false
  newKey.value = ''
  if (key && !taken(key)) emit('set', key, key.toLowerCase() === 'tags' ? [] : '')
}
const keyCls = 'tw:w-full tw:min-w-0 tw:h-24 tw:px-6 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12.5px] tw:outline-none tw:hover:bg-hover tw:focus:border-accent-line tw:focus:bg-field tw:focus:text-text'
const iconBtn = 'tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
const ROW = 'tw:grid tw:grid-cols-[22px_minmax(80px,180px)_minmax(0,1fr)_22px] tw:items-center tw:gap-4 tw:min-w-0'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0 tw:my-4 tw:pt-6 tw:px-10 tw:pb-8 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel tw:[contain:inline-size]" @mousedown.stop>
    <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-24 tw:whitespace-nowrap">
      <FoldHead icon="tag" kind="Свойства" :fold="fold" />
      <span class="tw:text-muted tw:font-data tw:text-[11px]">{{ props.props.length }}</span>
      <span class="tw:flex-1"></span>
      <button type="button" class="tw:inline-flex tw:items-center tw:h-22 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:font-data tw:text-muted tw:text-[11px] tw:hover:bg-hover tw:hover:text-text" title="Показать свойства текстом (YAML)" @click="emit('raw')">YAML</button>
    </div>
    <template v-if="open">
      <div v-for="p in props.props" :key="p.key" class="tw:group" :class="ROW">
        <button type="button" :class="iconBtn" :title="`Тип: ${PROP_TYPE_INFO[p.type].title}`" @click="pickType(p, $event)">
          <Icon :name="PROP_TYPE_INFO[p.type].icon" :size="13" />
        </button>
        <input :value="p.key" :class="keyCls" title="Название свойства" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.stop="(($event.target as HTMLInputElement).value = p.key), ($event.target as HTMLElement).blur()" @blur="rename(p, $event)" />
        <PropValueInput :name="p.key" :type="p.type" :value="p.value" @set="(v) => emit('set', p.key, v)" />
        <button type="button" class="tw:opacity-0 tw:group-hover:opacity-100 tw:hover:text-down-fg" :class="iconBtn" title="Убрать свойство" @click="emit('set', p.key, undefined)">
          <Icon name="x" :size="12" />
        </button>
      </div>
      <div :class="ROW">
        <span class="tw:inline-flex tw:items-center tw:justify-center tw:w-22 tw:text-muted"><Icon name="plus" :size="12" /></span>
        <SuggestInput v-if="adding" v-model="newKey" :options="propKeys.filter((k) => !taken(k))" :class="keyCls" placeholder="Название" @commit="add" @cancel="adding = false" />
        <button v-else type="button" class="tw:inline-flex tw:items-center tw:h-24 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:text-[12.5px] tw:text-left tw:hover:bg-hover tw:hover:text-text" @click="adding = true">Свойство</button>
      </div>
    </template>
    <Popover v-model:open="typeOpen" :anchor="typeBtn" :width="160" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
      <button v-for="t in PROP_TYPES" :key="t" type="button" class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:hover:bg-hover tw:[&.on]:text-accent-fg" :class="{ on: typeOf?.type === t }" @click="setType(t)">
        <Icon :name="PROP_TYPE_INFO[t].icon" :size="13" class="tw:flex-none tw:text-muted" />{{ PROP_TYPE_INFO[t].title }}
      </button>
    </Popover>
  </div>
</template>
