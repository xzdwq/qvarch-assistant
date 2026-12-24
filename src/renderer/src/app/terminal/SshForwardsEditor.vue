<script setup lang="ts">
/** A session's port forwards in its dialog: where to listen → where to lead, switched on with the connection or by hand. */
import { FORWARD_DIR_INFO, FORWARD_DIRS, LOOPBACK } from '@shared/ssh/forwards'
import Icon from '../../components/Icon.vue'
import MenuButton from '../../components/MenuButton.vue'
import { newForward, type ForwardDraft } from './useSessionEditor'

const forwards = defineModel<ForwardDraft[]>({ required: true })
const dirsOf = (f: ForwardDraft) => FORWARD_DIRS.map((d) => ({ label: FORWARD_DIR_INFO[d].label, title: FORWARD_DIR_INFO[d].hint, run: () => (f.dir = d) }))
const add = () => (forwards.value = [...forwards.value, newForward()])
const remove = (f: ForwardDraft) => (forwards.value = forwards.value.filter((x) => x.id !== f.id))
</script>

<template>
  <div class="tw:flex tw:flex-col tw:gap-6 tw:min-w-0">
    <div class="tw:flex tw:items-center tw:h-24 tw:text-text-2 tw:text-[12px]">
      <span>Проброс портов</span>
      <span class="tw:flex-1"></span>
      <button type="button" class="tw:inline-flex tw:p-5 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg" title="Добавить проброс" @click="add"><Icon name="plus" :size="13" /></button>
    </div>
    <div v-for="f in forwards" :key="f.id" class="tw:flex tw:flex-col tw:gap-6 tw:min-w-0 tw:p-8 tw:border tw:border-border tw:rounded-r2">
      <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0">
        <input v-model="f.bind" class="tw:flex-1 tw:min-w-0 tw:font-data" spellcheck="false" :placeholder="LOOPBACK" :title="`Адрес, на котором слушать; пусто — ${LOOPBACK}: виден только ${f.dir === 'local' ? 'этому компьютеру' : 'самому серверу'}`" />
        <input v-model.number="f.port" class="tw:flex-none tw:w-74 tw:font-data" type="number" min="1" max="65535" placeholder="порт" title="Порт, на котором слушать" />
        <Icon name="arrowRight" :size="12" class="tw:flex-none tw:text-muted" />
        <input v-model="f.toHost" class="tw:flex-1 tw:min-w-0 tw:font-data" spellcheck="false" :placeholder="LOOPBACK" :title="`Куда вести: адрес, видимый с ${f.dir === 'local' ? 'сервера' : 'этого компьютера'}`" />
        <input v-model.number="f.toPort" class="tw:flex-none tw:w-74 tw:font-data" type="number" min="1" max="65535" placeholder="порт" title="Порт, куда вести" />
      </div>
      <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
        <MenuButton :label="FORWARD_DIR_INFO[f.dir].label" :title="FORWARD_DIR_INFO[f.dir].hint" :items="dirsOf(f)" />
        <label class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:text-text-2 tw:text-[12px]"><input v-model="f.auto" class="tw:flex-none" type="checkbox" /><span class="tw:min-w-0 tw:truncate">Включать при подключении</span></label>
        <span class="tw:flex-1"></span>
        <button type="button" class="tw:inline-flex tw:flex-none tw:p-4 tw:border-0 tw:bg-transparent tw:text-muted tw:hover:text-down-fg" title="Убрать проброс" @click="remove(f)"><Icon name="trash" :size="12" /></button>
      </div>
    </div>
  </div>
</template>
