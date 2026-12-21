<script setup lang="ts">
/**
 * A chat document's facts, behind its «i» button: where it lies, when it was made and changed, its size, whether it is
 * saved, whether it is shared read-only; open it in the notebook from here.
 */
import { computed, ref } from 'vue'
import { findNode } from '@shared/vaultTree'
import { docFacts } from '@shared/agent/chatDocTabs'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { tree } from '@nb/workspace/vaultTreeStore'
import { docs, isDirty } from '@nb/workspace/noteDocs'
import { readonlyPath } from '@nb/workspace/sharedDocs'
import { longDate } from '@nb/domain/noteFacts'

const props = defineProps<{ path: string; btn: string }>()
const emit = defineEmits<{ open: [] }>()

const anchor = ref<HTMLElement>()
const open = ref(false)
const node = computed(() => findNode(tree.value, props.path))
const facts = computed(() => docFacts(docs.get(props.path)?.text ?? ''))
const rows = computed(() => [
  { k: 'Путь', v: props.path },
  { k: 'Создана', v: longDate(node.value?.ctime) || '—' },
  { k: 'Изменена', v: longDate(node.value?.mtime) || '—' },
  { k: 'Размер', v: `${facts.value.lines} строк · ${facts.value.words} слов · ${facts.value.chars} символов` },
  { k: 'Устройство', v: `заголовков ${facts.value.headings} · ссылок ${facts.value.links}` },
  { k: 'Состояние', v: [readonlyPath(props.path) ? 'общая, только чтение' : '', isDirty(props.path) ? 'сохраняется…' : 'сохранена'].filter(Boolean).join(' · ') },
])
</script>

<template>
  <button ref="anchor" :class="[btn, { on: open }]" title="О документе" @click="open = !open"><Icon name="info" :size="13" /></button>
  <Popover v-model:open="open" :anchor="anchor" :width="300" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-6 tw:p-10 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12px]">
    <div v-for="r in rows" :key="r.k" class="tw:grid tw:grid-cols-[78px_1fr] tw:gap-8">
      <span class="tw:text-muted">{{ r.k }}</span>
      <span class="tw:min-w-0 tw:break-words tw:text-text">{{ r.v }}</span>
    </div>
    <button class="tw:self-start tw:inline-flex tw:items-center tw:gap-6 tw:h-26 tw:mt-2 tw:px-10 tw:rounded-full" @click="(open = false), emit('open')"><Icon name="external" :size="12" />Открыть в Блокноте</button>
  </Popover>
</template>
