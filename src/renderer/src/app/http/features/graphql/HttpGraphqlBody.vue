<script setup lang="ts">
/** The body of a GraphQL request of the section: the editor over its variables. */
import type { HttpRequest } from '@shared/http'
import { varHints } from '@shared/httpEnv'
import { varCompletion } from '../../../../lib/httpVarCompletion'
import { useHttpView } from '../../httpViewContext'
import GraphqlEditor from './GraphqlEditor.vue'

defineProps<{ req: HttpRequest }>()
const { doc, varMap } = useHttpView().collection
const extensions = [varCompletion(() => varHints(doc))]
</script>

<template>
  <GraphqlEditor :body="req.body" :request="req" :doc="doc" :vars="varMap" :extensions="extensions" />
</template>
