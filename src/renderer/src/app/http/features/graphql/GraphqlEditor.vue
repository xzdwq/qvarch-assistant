<script setup lang="ts">
/**
 * A GraphQL request's editor: the document (highlighted, completed and checked by the server's schema), its variables,
 * the schema. In the HTTP section and in a note's request (each gives its own variables).
 */
import { graphql, graphqlLanguageSupport } from 'cm6-graphql'
import { computed, ref, watch } from 'vue'
import type { Extension } from '@codemirror/state'
import type { HttpBody, HttpDoc, HttpRequest } from '@shared/http'
import { fill, missingVars } from '@shared/httpFill'
import { formatGraphql, graphqlVariables, readGraphql, withOperation } from '@shared/graphql/document'
import type { operationFor } from '@shared/graphql/schema'
import CodeArea from '../../../../components/CodeArea.vue'
import Icon from '../../../../components/Icon.vue'
import { GHOST_BTN } from '../../httpLook'
import HttpGraphqlSchema from './HttpGraphqlSchema.vue'
import { heldSchema, recall, schemaKey } from './schemas'

/**
 * `body` — what is edited (the caller's own object); `request` — how the server is asked for its schema; `vars` — the
 * values of the app's `{{…}}`, `extensions` — how they are offered and shown; `single` — one operation only
 * (a note's block: which of several to run has no place in its text).
 */
const props = defineProps<{ body: Pick<HttpBody, 'text' | 'variables' | 'operation'>; request: HttpRequest; doc: HttpDoc; vars: Record<string, string>; extensions: Extension[]; minHeight?: number; single?: boolean; run?: () => void }>()
const body = computed(() => props.body)

const query = computed(() => fill(body.value.text, props.vars))
const read = computed(() => readGraphql(query.value))
const names = computed(() => read.value.operations.flatMap((o) => (o.name ? [o.name] : [])))
/** The operation that would run now (undefined — none is picked, or the text does not read). */
const current = computed(() => (read.value.operations.length === 1 ? read.value.operations[0] : read.value.operations.find((o) => o.name && o.name === body.value.operation)))
/** What is wrong with what is written, in a line. */
const problem = computed(() => {
  const unknown = missingVars(query.value, props.vars)
  if (read.value.error) return unknown.length ? `не задана {{${unknown[0]}}}` : read.value.error
  if (!current.value) return props.single ? 'в блоке может быть одна операция' : 'выберите операцию'
  if (current.value.kind === 'subscription') return 'подписки не поддерживаются'
  try {
    const given = graphqlVariables(body.value, props.vars) ?? {}
    const none = current.value.variables.filter((v) => v.required && given[v.name] === undefined)
    return none.length ? `не заданы: ${none.map((v) => `$${v.name}`).join(', ')}` : ''
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
})
const KINDS = { query: 'запрос', mutation: 'меняет данные', subscription: 'подписка' } as const

// ---------- the schema ----------
const key = computed(() => schemaKey(props.request, props.doc))
const schema = computed(() => heldSchema(key.value))
watch(key, (k) => void recall(k), { immediate: true })
/** (with the app's own {{variables}} in it the text is no GraphQL yet: nothing to check it by) */
const checked = computed(() => !!schema.value && !/\{\{/.test(body.value.text))
const language = computed(() => (checked.value ? graphql(schema.value) : [graphqlLanguageSupport()]))
const schemaOpen = ref(false)
function insert(op: ReturnType<typeof operationFor>): void {
  const next = withOperation(props.single ? { text: '' } : body.value, op)
  body.value.text = next.text
  body.value.variables = next.variables
  body.value.operation = next.operation
}
const CAP = 'tw:text-muted tw:text-[11.5px]'
</script>

<template>
  <div class="gql tw:flex tw:gap-10 tw:min-w-0">
    <div class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-6">
      <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-26 tw:whitespace-nowrap">
        <select v-if="read.operations.length > 1 && !single" v-model="body.operation" class="gqlop tw:h-26 tw:max-w-220 tw:py-0 tw:px-6 tw:text-[12px]" title="Какую операцию выполнить">
          <option :value="undefined" disabled>операция…</option>
          <option v-for="n in names" :key="n" :value="n">{{ n }}</option>
        </select>
        <span v-if="problem" class="gqlbad tw:min-w-0 tw:truncate tw:text-down-fg tw:text-[11.5px]" :title="problem">{{ problem }}</span>
        <span v-else-if="current" class="gqlok tw:min-w-0 tw:truncate tw:text-[11.5px]" :class="current.kind === 'mutation' ? 'tw:text-warn-fg' : 'tw:text-up-fg'">{{ current.name ? `${current.name}: ` : '' }}{{ KINDS[current.kind] }}</span>
        <span class="tw:flex-1"></span>
        <button :class="GHOST_BTN" @click="body.text = formatGraphql(body.text)">Форматировать</button>
        <button :class="[GHOST_BTN, 'gqlschema', { on: schemaOpen }]" :title="schema ? 'Операции сервера: найти и вставить' : 'Загрузить схему: подсказки полей, проверка, список операций'" @click="schemaOpen = !schemaOpen"><Icon name="list" :size="12" />Схема</button>
      </div>
      <CodeArea v-model="body.text" class="gqltext" :lang-ext="language" :extensions="extensions" :run="run" placeholder="query Имя { … }" :min-height="minHeight ?? 110" />
      <span :class="CAP">Переменные, JSON</span>
      <CodeArea class="gqlvars" :model-value="body.variables ?? ''" lang="json" :extensions="extensions" :run="run" placeholder="{ }" :min-height="minHeight ? 28 : 56" @update:model-value="body.variables = $event" />
    </div>
    <HttpGraphqlSchema v-if="schemaOpen" :request="request" :doc="doc" :schema-key="key" :schema="schema" @insert="insert" />
  </div>
</template>
