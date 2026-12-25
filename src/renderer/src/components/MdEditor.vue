<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { commentMarks, setCommentMarks } from '@nb/editor/comments'
import { mirrorToEditor } from '@nb/editor/mirrorToEditor'
import { peerCursors, setPeerCursors, setPeerSlots } from '@nb/editor/peerCursors'
import { componentOrigins } from '@nb/editor/components/componentOrigins'
import { lineAuthors, setLineAuthors } from '@nb/editor/lineAuthors'
import { lineAuthorsOf } from '@nb/workspace/noteAuthors'
import { presetPlaces } from '@nb/editor/presets/presetInsert'
import { NOTE_GOTO_EVENT, NOTE_PLACE_EVENT, placeShown, placeWanted } from '@nb/workspace/noteGoto'
import { placeLine } from '@shared/notebook/links'
import { blockIdentity } from '@nb/editor/components/blockIdentity'
import { peerCursorsIn, peerSlotsOf, tellCursor } from '@nb/workspace/sharedCursors'
import { commentsOf } from '@nb/workspace/noteComments'
import { Compartment, EditorState, Prec, Transaction } from '@codemirror/state'
import { splicesOf, withLf } from '@shared/textSplice'
import { docText } from '@nb/domain/noteParse'
import { EditorView, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { codeFolding, foldGutter, foldKeymap } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { looseFence } from '@shared/mdLooseFence'
import { eventLink, type EventRef } from '@shared/noteEvents'
import { noteRun, syncNoteData, syncTemplates } from '@nb/engine'
import { editorHost, refreshDecorations, COMPONENT_INPUT } from '@nb/editor/editorHost'
import { editorHighlighting, editorLook } from '@nb/editor/theme'
import { followScheme } from '../lib/editorScheme'
import { livePreview } from '@nb/editor/livePreview'
import { frontMatter } from '@nb/editor/frontMatter'
import { valueChips } from '@nb/editor/valueChips'
import { dateChips } from '@nb/editor/dateChips'
import { textAccentMarks } from '@nb/editor/textAccents'
import { eventChipsClock } from '@nb/editor/eventChips'
import { noteCompletion, privateCompletion } from '@nb/editor/fenceLanguages'
import { privateText } from '@nb/editor/privateText'
import { linkClicks } from '@nb/editor/links'
import { imagePasteAndDrop, insertImages } from '@nb/editor/images'
import { noteComponents } from '@nb/editor/components/componentWidget'
import { componentGuard, componentTail } from '@nb/editor/components/componentOps'
import { readonlyBlocks } from '@nb/editor/readonlyBlocks'
import { readingView } from '@nb/editor/reading'
import { askedBefore, readOnlyGuard } from '@nb/editor/readOnlyGuard'
import { loopBands } from '@nb/editor/loopBands'
import { minimapFeed } from '@nb/editor/minimap/minimapFeed'
import { recordingMarker, showRecordingPlace, takeRecordingPlace } from '@nb/editor/recording'
import { markKey, runEdit } from '@nb/editor/formatting'
import type { ToolAction } from '@nb/editor/toolbar/toolbarItems'
import { noteCommand } from '@nb/commands/registry'
import { useCommandMenu } from '@nb/editor/commandMenu/useCommandMenu'
import CommandMenu from '@nb/editor/commandMenu/CommandMenu.vue'
import { useFieldCommands } from '@nb/editor/commandMenu/useFieldCommands'
import { commandContext } from '@nb/editor/commandMenu/commandContext'
import FieldPickPop from '@nb/editor/commandMenu/FieldPickPop.vue'
import { useEditorContextMenu } from '@nb/editor/contextMenu/useEditorContextMenu'
import EditorContextMenu from '@nb/editor/contextMenu/EditorContextMenu.vue'
import '@nb/editor/editor.css'
import { CODE_LANGUAGES, fencedMarkdownHighlighting, indentFold } from '../lib/codeblocks'
import { transcribing } from '../lib/notebook'
import { eventsNow, eventsTick } from '../lib/noteEvents'

/**
 * The notebook's editor (CodeMirror 6), like Obsidian's Live Preview: what is finished reads as the result —
 * headings, bold, links, lists, checkboxes, quotes — and the Markdown signs show only where the cursor is.
 * Components (tables, runnable blocks…) draw themselves; «@» opens the menu of what to insert. This component only
 * puts the editor's extensions together (src/notebook/editor), keeps the text in step and serves the note view.
 */
// several roots (the editor, its menus): the classes it is given go onto the editor's box
defineOptions({ inheritAttrs: false })
/** `rec`: a recording into this note is going on (its place is shown in the text); `reading` — the reading mode (nothing edited, shown as it reads); `safe` — a document of the safe (nothing of it looked up or linked). */
const props = defineProps<{ text: string; rec?: { sec: number; level: number }; path?: string; readonly?: boolean; reading?: boolean; safe?: boolean }>()
const emit = defineEmits<{ change: [text: string]; wiki: [target: string]; transcribe: [audio: string]; dropAudio: [audio: string]; toEvent: [text: string, at: { from: number; to: number }]; exitUp: []; warn: [text: string]; record: []; pickImage: []; stopRec: []; ready: [view: EditorView]; gone: [view: EditorView] }>()

const host = ref<HTMLElement>()
let view: EditorView | undefined
/** Whether the text may be typed in (a shared note of a reader's, the reading mode — not), and how it is shown then. */
const mode = new Compartment()
const locked = computed(() => !!props.readonly || !!props.reading)
/** The same for the note's components: they know it before the text is closed (what is typed in them is written first). */
const partsLocked = ref(locked.value)
const modeOf = () => [EditorState.readOnly.of(locked.value), props.reading ? readingView : editingView]
const getView = () => view
followScheme(getView)

/** What the extensions ask of this component: the note's path, the events they raise. */
const hostApi = editorHost.of({
  readonly: partsLocked,
  notePath: () => props.path ?? '',
  transcribe: (rel) => emit('transcribe', rel),
  dropAudio: (rel) => emit('dropAudio', rel),
  openWiki: (target) => emit('wiki', target),
  warn: (text) => emit('warn', text),
  requestRecording: () => emit('record'),
  requestImage: () => emit('pickImage'),
})
const { menu: commandMenu, extensions: commandMenuExtensions, runAtCursor } = useCommandMenu(getView)
/** The toolbar's commands into a block's field being typed in (a table's cell). */
const fieldCommands = useFieldCommands(() => view?.dom)
const { menu: contextMenu, extension: contextMenuExtension } = useEditorContextMenu(getView, (text, at) => emit('toEvent', text, at))

// ---------- a recording going on: shown where it will be ----------
const recUi = reactive({ sec: 0, level: 0, onStop: () => emit('stopRec') })
watch(
  () => props.rec,
  (r) => {
    recUi.sec = r?.sec ?? 0
    recUi.level = r?.level ?? 0
  },
)
const recMarker = recordingMarker(recUi)

/** ↑ on the first line (its top row, a long line wraps) — up into the note's title. */
function exitUpFromFirstLine(v: EditorView): boolean {
  const sel = v.state.selection.main
  if (!sel.empty || v.state.doc.lineAt(sel.head).number !== 1) return false
  const a = v.coordsAtPos(sel.head)
  const b = v.coordsAtPos(0)
  if (a && b && Math.abs(a.top - b.top) > 2) return false
  emit('exitUp')
  return true
}
/** The editing's part of the editor: after every other key binding (the «@» menu's first). */
const editingView = Prec.low([
  highlightActiveLineGutter(),
  placeholder(props.safe ? 'Пишите… # заголовок, **жирный**, - список, @ — вставить компонент' : 'Пишите… # заголовок, **жирный**, - список, - [ ] задача, [[другая заметка]]'),
  keymap.of([{ key: 'ArrowUp', run: exitUpFromFirstLine }]),
  keymap.of([{ key: 'Mod-b', run: markKey('bold') }, { key: 'Mod-i', run: markKey('italic') }, indentWithTab, ...defaultKeymap, ...historyKeymap, ...searchKeymap, ...foldKeymap]),
])
/** Redraws the decorations (values, chips, players changed outside the text). */
const redraw = () => view?.dispatch({ effects: refreshDecorations.of(null) })

onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: props.text,
      extensions: [
        hostApi,
        privateText.of(!!props.safe),
        mode.of(modeOf()),
        readOnlyGuard,
        readonlyBlocks,
        history(),
        lineAuthors,
        lineNumbers(),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage, codeLanguages: CODE_LANGUAGES, extensions: [{ remove: ['SetextHeading'] }, looseFence] }),
        editorHighlighting,
        // (Markdown inside a ```markdown fence: its own colours, the note's own text untouched)
        fencedMarkdownHighlighting,
        codeFolding({ placeholderText: '…' }),
        foldGutter({ openText: '▾', closedText: '▸' }),
        indentFold,
        props.safe ? privateCompletion : noteCompletion,
        highlightSelectionMatches(),
        search({ top: true }),
        editorLook(),
        frontMatter,
        presetPlaces,
        livePreview,
        textAccentMarks,
        valueChips,
        dateChips,
        eventChipsClock,
        linkClicks,
        imagePasteAndDrop,
        commandMenuExtensions,
        noteComponents,
        commentMarks,
        peerCursors,
        loopBands,
        componentGuard,
        componentTail,
        recMarker,
        contextMenuExtension,
        EditorView.updateListener.of((u) => {
          // this person's cursor in a shared note: told to the others (typing — once it pauses)
          const sel = u.state.selection.main
          const own = u.transactions.some((tr) => !tr.annotation(Transaction.remote))
          if (props.path && own && u.view.hasFocus && (u.selectionSet || u.docChanged)) tellCursor(props.path, sel.anchor, sel.head, u.docChanged)
          if (!u.docChanged) return
          emit('change', docText(u.state.doc))
          scheduleSync()
        }),
        componentOrigins,
        blockIdentity,
        minimapFeed,
      ],
    }),
  })
  emit('ready', view)
  if (props.text.includes('qvarch://')) void eventsNow()
})
onBeforeUnmount(() => {
  clearTimeout(syncTimer)
  if (view) emit('gone', view)
  view?.destroy()
})

// ---------- the note's values ----------
// the note's data blocks and templates in its context (those off screen too), a moment after typing stops
let syncTimer: ReturnType<typeof setTimeout> | undefined
function scheduleSync(): void {
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    if (!props.path || !view) return
    const text = view.state.doc.toString()
    syncNoteData(props.path, text)
    syncTemplates(props.path, text)
  }, 400)
}
onMounted(() => {
  if (!props.path) return
  syncNoteData(props.path, props.text)
  syncTemplates(props.path, props.text)
})
// the note's values changed: {{ }} redrawn, templates filled again (the ones off screen too)
watch(
  () => {
    if (!props.path) return ''
    const ctx = noteRun(props.path).ctx
    return JSON.stringify(Object.keys(ctx).map((k) => [k, ctx[k].at]))
  },
  () => {
    redraw()
    if (props.path && view) syncTemplates(props.path, view.state.doc.toString())
  },
)
// a loop's pass picked or finished: {{ }} in the loop redrawn (they show the pass picked)
watch(
  () => (props.path ? JSON.stringify(Object.entries(noteRun(props.path).loops).map(([k, l]) => [k, l.sel, l.state, l.passes.filter((p) => p.state !== 'run').length])) : ''),
  redraw,
)
// the events' list reloaded / a transcription started or failed: the chips and players follow
watch(eventsTick, redraw)
watch(() => [...transcribing.entries()].join(), redraw)

// the same note changed elsewhere (another pane, a transcript, a reload, someone else in a shared note): only the
// changed middle is replaced, out of this editor's undo (Ctrl+Z takes back one's own edits only)
watch(
  () => props.text,
  (text) => {
    if (!view) return
    // each changed place apart: the cursor and the marks between them stay where they are
    const ss = splicesOf(docText(view.state.doc), withLf(text))
    // (marked remote: not this person's edit — no origin of theirs, no cursor told)
    if (ss.length) view.dispatch({ changes: ss.map((s) => ({ from: s.at, to: s.at + s.del, insert: s.ins })), annotations: [Transaction.addToHistory.of(false), Transaction.remote.of(true)] })
  },
)
// a shared note one may only read, the reading mode: no typing; what was being typed in a block is written first
watch([locked, () => !!props.reading], ([lock, reading], [was]) => {
  if (!view) return
  const at = document.activeElement
  if (lock && !was && at instanceof HTMLElement && at !== view.contentDOM && view.dom.contains(at)) at.blur()
  if (lock) partsLocked.value = true
  view.dispatch({ effects: mode.reconfigure(modeOf()) })
  partsLocked.value = lock
  if (reading) view.focus()
})
// a shared note's comments: their open ones' places marked (they move with anyone's edits)
mirrorToEditor(getView, () => (props.path ? commentsOf(props.path).flatMap((c) => (c.at && !c.at.gone && !c.room.resolved ? [{ room: c.room.id, from: c.at.from, to: c.at.to }] : [])) : []), setCommentMarks)
// a shared note's other participants: their cursors where they are now (they follow everyone's edits)
mirrorToEditor(getView, () => (props.path ? peerCursorsIn(props.path) : []), setPeerCursors)
// the members' colours (each their own, by the order they joined)
mirrorToEditor(getView, () => (props.path ? peerSlotsOf(props.path) : new Map<string, number>()), setPeerSlots)
// who changed each line last (a person's colour, an AI agent's mark — by the line numbers)
mirrorToEditor(getView, () => (props.path ? lineAuthorsOf(props.path) : new Map()), setLineAuthors)
/** A place of this note shown (a comment's «к тексту»): selected and scrolled to. */
function onGoto(e: Event): void {
  const d = (e as CustomEvent<{ path: string; from: number; to: number }>).detail
  if (!view || d.path !== props.path) return
  const len = view.state.doc.length
  view.dispatch({ selection: { anchor: Math.min(d.from, len), head: Math.min(d.to, len) }, scrollIntoView: true })
  view.focus()
}
onMounted(() => window.addEventListener(NOTE_GOTO_EVENT, onGoto))
onBeforeUnmount(() => window.removeEventListener(NOTE_GOTO_EVENT, onGoto))
/** A place a link asked for (noteGoto): its line selected, in the middle of the view — once the text is in. */
function showPlace(): void {
  const place = props.path ? placeWanted(props.path) : undefined
  if (!view || !place || !props.text) return
  placeShown(props.path!)
  if (typeof place === 'object') return revealAt(place.line, place.col, place.len)
  const at = placeLine(view.state.doc.toString(), place)
  if (at === undefined) return
  const line = view.state.doc.line(at + 1)
  view.dispatch({ selection: { anchor: line.from, head: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) })
  view.focus()
}
watch([() => props.path, () => !!props.text], () => setTimeout(showPlace))
onMounted(() => {
  window.addEventListener(NOTE_PLACE_EVENT, showPlace)
  setTimeout(showPlace)
})
onBeforeUnmount(() => window.removeEventListener(NOTE_PLACE_EVENT, showPlace))
/** Goes to a place (a search hit): selects it and scrolls it into the middle. */
function revealAt(line: number, col = 0, len = 0): void {
  if (!view) return
  const l = view.state.doc.line(Math.min(view.state.doc.lines, line + 1))
  const from = Math.min(l.to, l.from + col)
  view.dispatch({ selection: { anchor: from, head: Math.min(l.to, from + len) }, effects: EditorView.scrollIntoView(from, { y: 'center' }) })
  view.focus()
}

/** A toolbar button carried out at the cursor: a formatting edit, an «@» command, a step of the history. */
function runTool(a: ToolAction): void {
  if (!view || locked.value) return
  const v = view
  // (a block's field being typed in takes a command's text — a date, an emoji — before the note does)
  if (a.kind === 'command' && fieldCommands.runInField(noteCommand(a.id), () => commandContext(v, props.path ?? '', ''))) return
  view.focus()
  switch (a.kind) {
    case 'edit':
      return void runEdit(view, a.edit)
    case 'command':
      return runAtCursor(noteCommand(a.id))
    case 'history':
      return void (a.dir === 'undo' ? undo : redo)(view)
  }
}

defineExpose({
  focus: () => view?.focus(),
  runTool,
  /** The whole text chosen, the editor focused (Ctrl+A when the focus is outside the text: only this note). */
  selectAll(): void {
    if (!view) return
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length }, scrollIntoView: false })
    view.focus()
  },
  /** The whole text taken away as an edit of one's own (Ctrl+Z brings it back). */
  clearText(): void {
    if (!view || !view.state.doc.length) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length }, selection: { anchor: 0 }, userEvent: 'delete', scrollIntoView: true })
    view.focus()
  },
  /**
   * A click on the note's empty places (under its last line, beside it in the margins): the cursor to the nearest
   * place of the text — under the text, its end; beside a line, that line's nearest end.
   */
  focusAt(x: number, y: number): void {
    if (!view) return
    const c = view.contentDOM.getBoundingClientRect()
    const end = view.coordsAtPos(view.state.doc.length)
    const pos = end && y > end.bottom ? view.state.doc.length : view.posAtCoords({ x: Math.min(Math.max(x, c.left + 2), c.right - 2), y: Math.min(Math.max(y, c.top + 1), c.bottom - 1) }, false)
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: false })
    view.focus()
  },
  /** A recording's place shown: under the cursor's line (where the recording will go), or where it was in the note's last editor. */
  startRecMarker(at?: number): void {
    if (view) showRecordingPlace(view, at)
  },
  /** The recording's place (null — none), the mark taken away. */
  takeRecMarker(): number | null {
    return view ? takeRecordingPlace(view, recMarker) : null
  },
  /** A recording's line put at a place: on its empty line, else on a line of its own after it. */
  insertAudioAt(pos: number, text: string): void {
    if (!view) return
    const line = view.state.doc.lineAt(Math.min(pos, view.state.doc.length))
    const last = line.number === view.state.doc.lines
    const ins = line.length ? `\n${text}${last ? '\n' : ''}` : `${text}${last ? '\n' : ''}`
    const at = line.length ? line.to : line.from
    view.dispatch({ changes: { from: at, insert: ins }, selection: { anchor: at + ins.length }, annotations: [Transaction.userEvent.of(COMPONENT_INPUT), askedBefore.of(true)], scrollIntoView: !locked.value })
  },
  /**
   * A piece of the text («В событие») replaced by the event made from it — where it still is (the text may have
   * moved meanwhile), else after the cursor's line.
   */
  linkEvent(at: { from: number; to: number }, text: string, ev: Pick<EventRef, 'day' | 'id' | 'label'>): void {
    if (!view) return
    const doc = view.state.doc.toString()
    const link = eventLink(ev)
    let from = doc.slice(at.from, at.to).trim() === text ? at.from : doc.indexOf(text)
    let to = from >= 0 ? (doc.slice(at.from, at.to).trim() === text ? at.to : from + text.length) : -1
    if (from < 0) {
      from = to = view.state.doc.lineAt(view.state.selection.main.head).to
      view.dispatch({ changes: { from, insert: ` ${link}` } })
      return
    }
    view.dispatch({ changes: { from, to, insert: link }, selection: { anchor: from + link.length } })
  },
  /** Pictures (already in the vault) into the note, at the cursor's line. */
  insertImages(rels: string[]): void {
    if (view && !locked.value) insertImages(view, rels)
  },
  /** The cursor at the very start of the text (coming down from the title). */
  focusStart(): void {
    if (!view) return
    view.dispatch({ selection: { anchor: 0 }, scrollIntoView: true })
    view.focus()
  },
  /** Inserts text as its own lines after the cursor's line. */
  insertBlock(text: string): void {
    if (!view) return
    const s = view.state
    const line = s.doc.lineAt(s.selection.main.head)
    const at = line.length ? line.to : line.from
    // a blank line before: the recording is not glued to a list or a paragraph
    const ins = (line.length ? '\n\n' : '') + text + '\n'
    view.dispatch({ changes: { from: at, insert: ins }, selection: { anchor: at + ins.length }, scrollIntoView: true })
    view.focus()
  },
})
</script>

<template>
  <div ref="host" v-bind="$attrs" class="mde tw:box-border tw:w-full tw:max-w-(--note-max,820px) tw:my-0 tw:mx-auto tw:py-0 tw:px-(--note-pad,0px) tw:min-h-0"></div>
  <CommandMenu :menu="commandMenu" />
  <FieldPickPop :fc="fieldCommands" />
  <EditorContextMenu :menu="contextMenu" />
</template>
