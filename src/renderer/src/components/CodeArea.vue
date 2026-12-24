<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EditorView, basicSetup } from 'codemirror'
import { EditorState, Compartment, Prec, type Extension } from '@codemirror/state'
import { keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { acceptCompletion } from '@codemirror/autocomplete'
import { useBlockReadonly } from '@nb/ui/blockReadonly'
import { languageOf } from '../lib/codeLang'
import { codeHighlighting } from '../lib/codeHighlight'
import { editorScheme, followScheme } from '../lib/editorScheme'

/** A code field (CodeMirror): JS / JSON / SQL / XML / YAML… or plain text, the app's colours, Tab indents. */
/**
 * `langExt` — the language set up by the caller (a SQL dialect with a database's tables for completion) instead of
 * `lang`'s; `run` — Ctrl+Enter runs (and only runs: no new line).
 */
const props = withDefaults(defineProps<{ modelValue: string; lang?: string; langExt?: Extension; placeholder?: string; readonly?: boolean; minHeight?: number; fill?: boolean; run?: () => void; extensions?: Extension[] }>(), { lang: 'text', minHeight: 120 })
/** `userEdit` — the text changed by the person (typed, deleted, pasted, undone) — never by a change from outside. */
const emit = defineEmits<{ 'update:modelValue': [v: string]; userEdit: [v: string] }>()
/** The transaction kinds that are the person's own editing. */
const USER_EVENTS = ['input', 'delete', 'undo', 'redo', 'move'] as const
const host = ref<HTMLElement>()
let view: EditorView | undefined
const langC = new Compartment()
/** Typed in or not: as it is asked, and never in a note that is only read. */
const readC = new Compartment()
const noteReadonly = useBlockReadonly()
const readOnlyNow = () => EditorState.readOnly.of(!!props.readonly || noteReadonly.value)
/** The language put in when loaded (a later choice wins over a slow earlier one). */
let langSeq = 0
async function setLang(l: string): Promise<void> {
  const my = ++langSeq
  const ext = props.langExt ?? (await languageOf(l))
  if (my === langSeq) view?.dispatch({ effects: langC.reconfigure(ext) })
}
// (before every other key binding: the editor's own Mod-Enter inserts a line; Tab — the indent)
const runKeys = Prec.highest(
  keymap.of([
    // Tab takes the suggestion while the list is open (as Enter does); with no list — a Tab as always
    { key: 'Tab', run: acceptCompletion },
    {
      key: 'Mod-Enter',
      run: () => {
        if (!props.run) return false
        props.run()
        return true
      },
    },
  ]),
)
const theme = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'var(--field-bg)', fontSize: '12.5px', border: '1px solid var(--border-2)', borderRadius: 'var(--r2)' },
  '&.cm-focused': { outline: 'none', borderColor: 'var(--accent-edge)' },
  '.cm-content': { fontFamily: 'var(--font-data)', caretColor: 'var(--accent-fg)' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--dim)' },
  '.cm-activeLine': { backgroundColor: 'var(--code-active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--muted)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'rgb(var(--accent-rgb) / 0.3) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--accent-fg)' },
  '.cm-placeholder': { color: 'var(--code-placeholder)' },
  '.cm-tooltip': { background: 'var(--pop)', border: '1px solid var(--border-2)' },
  '.cm-scroller': { minHeight: `${props.minHeight}px` },
})
onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        runKeys,
        basicSetup,
        keymap.of([indentWithTab]),
        langC.of([]),
        codeHighlighting,
        theme,
        editorScheme(),
        ...(props.placeholder ? [cmPlaceholder(props.placeholder)] : []),
        readC.of(readOnlyNow()),
        EditorView.lineWrapping,
        ...(props.extensions ?? []),
        EditorView.updateListener.of((u) => {
          if (!u.docChanged) return
          const text = u.state.doc.toString()
          emit('update:modelValue', text)
          if (u.transactions.some((t) => USER_EVENTS.some((e) => t.isUserEvent(e)))) emit('userEdit', text)
        }),
      ],
    }),
  })
  void setLang(props.lang)
})
// changed from outside (another request opened, «Форматировать»)
watch(
  () => props.modelValue,
  (v) => {
    if (view && v !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } })
  },
)
watch(
  () => [props.lang, props.langExt] as const,
  () => void setLang(props.lang),
)
watch([() => props.readonly, noteReadonly], () => view?.dispatch({ effects: readC.reconfigure(readOnlyNow()) }))
followScheme(() => view)
onBeforeUnmount(() => view?.destroy())
</script>

<template>
  <div ref="host" class="ca tw:min-w-0 tw:[&.fill]:h-full" :class="{ fill }"></div>
</template>

<style scoped src="./CodeArea.css"></style>
