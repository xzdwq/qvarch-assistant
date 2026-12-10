import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { fileKindOf } from '@shared/transport/chat'
import { fileRefusal } from '@renderer/lib/chatFileView'

/** What waits to go with the next message: a file (a picture — its preview), or a note / a folder of the notebook. */
export type ChatDraft = { kind: 'file'; file: File; url?: string } | { kind: 'notes'; rel: string; withRuns: boolean; dir: boolean }

/** A draft's name as shown under the input. */
export function draftName(d: ChatDraft): string {
  switch (d.kind) {
    case 'file':
      return d.file.name
    case 'notes':
      return d.rel.replace(/\/+$/, '').split('/').pop()?.replace(/\.(md|qboard)$/i, '') || d.rel
  }
}

/** A draft's icon when it is no picture. */
export function draftIcon(d: ChatDraft): string {
  switch (d.kind) {
    case 'file':
      return 'file'
    case 'notes':
      return d.dir ? 'folder' : 'notebook'
  }
}
/** A picture's preview (none — not a picture). */
export const draftPicture = (d: ChatDraft): string | undefined => (d.kind === 'file' ? d.url : undefined)

/**
 * The attachments of the message being written: files pasted (a screenshot, copied files — copied text stays text),
 * dropped, picked; notes / folders picked in the notebook. Each shown under the input (a picture — as a picture)
 * until it goes with the message or is taken away. A file too big — said. The same note twice — once.
 */
export function useChatDrafts() {
  const drafts = shallowRef<ChatDraft[]>([])
  const refused = ref('')
  const free = (d: ChatDraft) => d.kind === 'file' && d.url && URL.revokeObjectURL(d.url)

  function add(files: Iterable<File>): void {
    refused.value = ''
    const more: ChatDraft[] = []
    for (const file of files) {
      const no = fileRefusal(file)
      if (no) refused.value = no
      else more.push({ kind: 'file', file, url: fileKindOf(file.type) === 'image' ? URL.createObjectURL(file) : undefined })
    }
    drafts.value = [...drafts.value, ...more]
  }
  /** A note / a folder of the notebook to go with the message (picked again — with the results as picked last). */
  function addNotes(rel: string, withRuns: boolean, dir: boolean): void {
    const rest = drafts.value.filter((d) => d.kind !== 'notes' || d.rel !== rel)
    drafts.value = [...rest, { kind: 'notes', rel, withRuns, dir }]
  }
  function remove(d: ChatDraft): void {
    free(d)
    drafts.value = drafts.value.filter((x) => x !== d)
  }
  onBeforeUnmount(() => drafts.value.forEach(free))

  // (the chat stands in a note: its paste / drop are its own, not the note's)
  function onPaste(e: ClipboardEvent): void {
    const dt = e.clipboardData
    if (!dt || dt.getData('text/plain').trim() || !dt.files.length) return
    e.preventDefault()
    e.stopPropagation()
    add(dt.files)
  }
  function onDragOver(e: DragEvent): void {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
  }
  function onDrop(e: DragEvent): void {
    const files = e.dataTransfer?.files
    if (!files?.length) return
    e.preventDefault()
    e.stopPropagation()
    add(files)
  }
  return { drafts, refused, add, addNotes, remove, onPaste, onDragOver, onDrop }
}
