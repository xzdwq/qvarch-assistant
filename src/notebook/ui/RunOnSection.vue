<script setup lang="ts">
/** What a block is run by (the gear's section): the note's values whose every change runs it — none: by hand and by «Выполнить всё». */
import { computed } from 'vue'
import type { RunOnSetting } from './blockSettings'

const props = defineProps<{ setting: RunOnSetting }>()
const picked = computed(() => new Set(props.setting.names))
/** The ones its text uses first; one picked that nothing gives now — still there, to be taken off. */
const offered = computed(() => {
  const list = props.setting.offered()
  const known = new Set(list.map((o) => o.name))
  return [...props.setting.names.filter((n) => !known.has(n)).map((name) => ({ name, used: false, gone: true })), ...list.map((o) => ({ ...o, gone: false }))]
})
function flip(name: string): void {
  const next = new Set(picked.value)
  if (!next.delete(name)) next.add(name)
  props.setting.set([...next])
}
</script>

<template>
  <p v-if="setting.inLoop" class="tw:m-0 tw:text-muted tw:text-[12px]">В цикле блок запускают проходы.</p>
  <template v-else>
    <div class="tw:flex tw:flex-col tw:max-h-180 tw:overflow-y-auto">
      <label v-for="o in offered" :key="o.name" class="tw:flex tw:items-center tw:gap-6 tw:h-24 tw:text-text tw:text-[12px] tw:whitespace-nowrap">
        <input type="checkbox" :checked="picked.has(o.name)" @change="flip(o.name)" /><code class="tw:truncate tw:font-data" :class="{ 'tw:text-warn': o.gone }">{{ o.name }}</code>
        <span v-if="o.gone" class="tw:text-warn">нет в заметке</span><span v-else-if="o.used" class="tw:text-muted">используется в блоке</span>
      </label>
    </div>
    <p class="tw:m-0 tw:text-muted tw:text-[12px]">{{ offered.length ? 'Каждое новое значение (у потока — каждое сообщение) запускает блок. «Выполнить всё» отдельно его не запускает.' : 'Дайте имя блоку, от которого запускать этот.' }}</p>
  </template>
</template>
