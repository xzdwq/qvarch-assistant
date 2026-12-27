<script setup lang="ts">
/** The server's schema beside the query: loaded from it or from a file, its operations searched, one put in by a click. */
import type { GraphQLSchema } from 'graphql'
import { computed, ref, useTemplateRef } from 'vue'
import type { HttpDoc, HttpRequest } from '@shared/http'
import { remoteError } from '@shared/remoteError'
import { FIELD_KINDS, findFields, operationFor, schemaFields, type FieldKind, type SchemaField } from '@shared/graphql/schema'
import Icon from '../../../../components/Icon.vue'
import { GHOST_BTN, HINT, ICON_BTN, SEG, SEG_BTN } from '../../httpLook'
import { forgetSchema, loadSchema, takeSchema } from './schemas'

const props = defineProps<{ request: HttpRequest; doc: HttpDoc; schemaKey: string; schema?: GraphQLSchema }>()
const emit = defineEmits<{ insert: [op: ReturnType<typeof operationFor>] }>()
const busy = ref(false)
const error = ref('')
/** Something done with the schema: one at a time, a failure — in words. */
async function act(work: () => Promise<unknown>): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await work()
  } catch (e) {
    error.value = remoteError(e)
  } finally {
    busy.value = false
  }
}
const load = () => act(() => loadSchema(props.request, props.doc))
const file = useTemplateRef<HTMLInputElement>('file')
function fromFile(e: Event): void {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (f && props.schemaKey) void act(async () => takeSchema(props.schemaKey, await f.text()))
}

const KIND_LABEL: Record<FieldKind, string> = { query: 'Запросы', mutation: 'Изменения' }
const SHOWN_MAX = 100
const kind = ref<FieldKind>('query')
const search = ref('')
const all = computed(() => (props.schema ? schemaFields(props.schema) : []))
const countOf = (k: FieldKind) => all.value.filter((f) => f.kind === k).length
const found = computed(() => findFields(all.value.filter((f) => f.kind === kind.value), search.value))
function put(f: SchemaField): void {
  if (props.schema) emit('insert', operationFor(props.schema, f.kind, f.name))
}
</script>

<template>
  <aside class="gqlside tw:flex-none tw:w-300 tw:h-330 tw:flex tw:flex-col tw:gap-6 tw:min-w-0 tw:p-8 tw:border tw:border-border tw:rounded-r3 tw:bg-panel-2">
    <input ref="file" type="file" accept=".graphql,.graphqls,.gql,.json" class="tw:hidden" @change="fromFile" />
    <template v-if="schema">
      <div class="tw:flex tw:items-center tw:gap-2">
        <input v-model="search" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:text-[12px]" placeholder="Найти операцию" spellcheck="false" />
        <button :class="ICON_BTN" title="Загрузить с сервера заново" :disabled="busy" @click="load"><Icon name="refresh" :size="13" /></button>
        <button :class="ICON_BTN" title="Из файла: SDL или JSON" :disabled="busy" @click="file?.click()"><Icon name="paperclip" :size="13" /></button>
        <button :class="ICON_BTN" title="Убрать схему" :disabled="busy" @click="act(() => forgetSchema(schemaKey))"><Icon name="trash" :size="13" /></button>
      </div>
      <span :class="SEG"><button v-for="k in FIELD_KINDS" :key="k" :class="[SEG_BTN, { on: kind === k }]" @click="kind = k">{{ KIND_LABEL[k] }} {{ countOf(k) }}</button></span>
      <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:flex tw:flex-col">
        <button v-for="f in found.slice(0, SHOWN_MAX)" :key="f.name" class="gqlfield tw:flex-none tw:block tw:w-full tw:py-3 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:truncate tw:font-data tw:text-[12px] tw:hover:bg-hover" :title="[f.signature, f.deprecated ? 'Устарело' : '', f.about, 'Нажмите, чтобы вставить готовый запрос'].filter(Boolean).join('\n')" @click="put(f)"><span :class="f.deprecated ? 'tw:line-through tw:text-muted' : 'tw:text-text-hi'">{{ f.name }}</span><span class="tw:text-muted">{{ f.signature.slice(f.name.length) }}</span></button>
        <p v-if="!found.length" :class="HINT">Ничего не нашлось</p>
        <p v-else-if="found.length > SHOWN_MAX" :class="HINT">Ещё {{ found.length - SHOWN_MAX }} — уточните поиск</p>
      </div>
    </template>
    <template v-else>
      <p :class="HINT">По схеме сервера редактор подсказывает поля и проверяет запрос, а операцию можно вставить готовой.</p>
      <div class="tw:flex tw:gap-6">
        <button :class="GHOST_BTN" :disabled="busy || !schemaKey" @click="load">{{ busy ? 'Загружаю…' : 'Загрузить с сервера' }}</button>
        <button :class="GHOST_BTN" :disabled="busy || !schemaKey" title="SDL (.graphql) или JSON ответа на запрос схемы" @click="file?.click()">Из файла</button>
      </div>
      <p v-if="!schemaKey" :class="HINT">Сначала задайте адрес запроса.</p>
    </template>
    <p v-if="error" class="gqlsideerr tw:m-0 tw:max-h-80 tw:overflow-y-auto tw:text-down-fg tw:text-[12px] tw:wrap-anywhere">{{ error }}</p>
  </aside>
</template>
