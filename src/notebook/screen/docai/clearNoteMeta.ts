import { clearNoteRuns } from '@nb/engine'
import { forgetDocAi } from '@nb/workspace/docAiStore'
import { forgetAgentLines } from '@nb/workspace/noteAuthors'

/** What a note's metadata is, for the confirmations (a shared note's AI memory and journal are everyone's: they stay). */
export const noteMetaWhat = (shared: boolean): string =>
  shared
    ? 'результаты блоков (значения, снимки, трассировки) и отметки строк агентов. Память и журнал ИИ общей заметки — общие, они останутся'
    : 'результаты блоков (значения, снимки, трассировки), память и журнал ИИ, отметки строк агентов'

/**
 * A note's metadata cleared: its runs (results, screenshots, traces), the AI's memory and journal, its agents' lines —
 * on disk, and what the open note shows now (emptied in place). Its text, colour and emoji stay. A shared note's AI
 * part lives in its shared document (everyone's): it stays.
 */
export async function clearNoteMeta(path: string): Promise<void> {
  await window.qa.vaultClearMeta(path)
  clearNoteRuns(path)
  forgetDocAi(path)
  forgetAgentLines(path)
}
