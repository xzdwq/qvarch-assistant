import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { audioEmbed, remapPath } from '@shared/vault'
import { useRecorder } from '@renderer/lib/recorder'
import { remoteError } from '../../shared/remoteError'
import { editNote, loadedDoc } from '@nb/workspace/noteDocs'
import { layout, type Pane } from '@nb/workspace/paneLayout'
import { isViewTab } from '@nb/workspace/viewTabs'
import { onRemap, putTranscript } from '@nb/workspace/noteSync'
import { transcribe, transcribeError, TranscribeCancelled } from '@nb/workspace/transcription'
import { NoteEditors, type NoteEditor } from './noteEditors'

/** Voice into the open note (its place shown in the text while recording — started by «@»); transcribed after. */
export function useNoteVoice(say: (t: string) => void, editors: NoteEditors) {
  const recorder = useRecorder()
  /** Recording into a note; `inline` — its place is shown in the text of an editor; `at` — where it was in the last one. */
  const recInto = ref<{ path: string; pane: string; inline?: boolean; at?: number }>()
  /** The editor showing the place. */
  let marked: NoteEditor | undefined
  /** The pane with the recording's bar: its place is not on the screen (none — it is, or nothing is recorded). */
  const recBarPane = computed(() => {
    const rec = recInto.value
    if (!rec) return undefined
    const pane = layout.panes.find((p) => p.id === rec.pane) ?? layout.panes[0]
    return rec.inline && pane.active === rec.path ? undefined : pane.id
  })
  /** The place shown in an editor of the note (its pane's first), when it is in none. */
  function showPlace(): void {
    const rec = recInto.value
    if (!rec || rec.inline) return
    const pane = [...layout.panes].sort((a, b) => Number(b.id === rec.pane) - Number(a.id === rec.pane)).find((p) => editors.get(NoteEditors.key(p, rec.path)))
    if (!pane) return
    marked = editors.get(NoteEditors.key(pane, rec.path))
    marked?.startRecMarker(rec.at)
    Object.assign(rec, { pane: pane.id, inline: true })
  }
  /** The place taken off its editor, remembered. */
  function takePlace(): void {
    const rec = recInto.value
    const at = marked?.takeRecMarker()
    marked = undefined
    if (rec) Object.assign(rec, { inline: false, at: at ?? rec.at })
  }
  /** A note's editor is there / goes (renamed, its tab moved or closed): the place goes on in the one that is there now. */
  const editorReady = () => void nextTick(showPlace)
  function editorGone(ed: NoteEditor | undefined): void {
    if (!ed || ed !== marked) return
    takePlace()
    void nextTick(showPlace)
  }
  onBeforeUnmount(
    onRemap((from, to) => {
      if (recInto.value) recInto.value.path = remapPath(recInto.value.path, from, to)
    }),
  )

  async function startRec(p: Pane): Promise<void> {
    const path = p.active
    if (!path || isViewTab(path)) return
    if (recorder.rec.value) return void stopRec()
    if (await recorder.start('voice')) {
      recInto.value = { path, pane: p.id }
      showPlace()
    } else say(recorder.error.value)
  }
  let stopping = false
  /** The recording saved and put where it was made (the marker's place, else the end of the note). */
  async function stopRec(): Promise<void> {
    if (stopping) return
    stopping = true
    try {
      const r = await recorder.stop()
      const into = recInto.value
      if (!into) return
      if (!r) return say('Слишком короткая запись')
      const rel = await window.qa.vaultSaveAudio(new Uint8Array(await r.blob.arrayBuffer()))
      await putRecording(into, audioEmbed(rel)).catch((e: unknown) => {
        throw new Error(`Запись сохранена (${rel}), но в заметку не встала: ${remoteError(e)}`)
      })
      const path = into.path
      const s = await window.qa.getSettings()
      if (s.voice.enabled && s.voice.autoTranscribe && (await window.qa.voiceState()).modelReady) void transcribeInto(path, rel)
    } catch (e) {
      say(remoteError(e))
    } finally {
      takePlace()
      recInto.value = undefined
      stopping = false
    }
  }
  /** The recording's line put in: in the editor that shows its place, else (no editor of the note) at the note's end. */
  async function putRecording(into: { path: string }, embed: string): Promise<void> {
    const at = marked?.takeRecMarker() ?? null
    if (marked && at !== null) return marked.insertAudioAt(at, embed)
    await editNote(into.path, (text) => `${text.replace(/\s*$/, '')}\n\n${embed}\n`)
  }
  async function transcribeInto(from: string, rel: string): Promise<void> {
    // (renamed or moved while it was transcribed: under its recording where the note is now)
    let path = from
    const stop = onRemap((a, b) => (path = remapPath(path, a, b)))
    try {
      const text = await transcribe(rel)
      // (the note is gone: its text is not wanted)
      const there = await loadedDoc(path).catch(() => undefined)
      if (there) putTranscript(path, rel, text)
    } catch (e) {
      // the recording was deleted meanwhile: nothing to say
      if (e instanceof TranscribeCancelled) return
      say(transcribeError.value || 'Не удалось расшифровать')
    } finally {
      stop()
    }
  }
  return { recorder, recInto, recBarPane, startRec, stopRec, transcribeInto, editorReady, editorGone }
}
