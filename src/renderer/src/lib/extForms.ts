import { fenceKindOfInfoLine } from '@nb/domain/findBlocks'
import { isRunnableKind } from '@nb/blocks/specs'
import { shallowRef } from 'vue'
import type { FormSpec, FormValues } from '@shared/extensions/extForm'
import { FormQueue, type WaitingForm } from '@shared/extensions/formQueue'
import { htmlMd } from '@shared/web/htmlMd'
import { htmlTree } from './htmlTree'
import type { ServedOp } from '@shared/serveOps'

/** The extensions' forms (`ext.app.ui.form`): the one shown now, and how many wait after it. */
export const shownForm = shallowRef<{ form: WaitingForm; after: number }>()
const queue = new FormQueue(() => {
  const form = queue.current()
  shownForm.value = form && { form, after: queue.size - 1 }
})

/** The person's answer to the form shown (null — cancelled). */
export const answerForm = (v: FormValues | null): void => queue.answer(v)

/** A code sample's language as a note may have it: one the notebook runs by itself (http, sql…) — plain text. */
const quietLang = (lang: string): string => {
  const kind = fenceKindOfInfoLine(lang)
  return kind && isRunnableKind(kind) ? 'text' : lang
}

/** What the extensions' actions ask of the window (main/extensions/app): a form, the forms taken away, a page made Markdown. */
export const extensionOps: Record<string, ServedOp> = {
  extForm: async (a) => queue.add(String(a.extId), String(a.name), a.spec as FormSpec, String(a.ask)),
  extFormGone: async (a) => {
    queue.drop(String(a.extId), String(a.ask))
    return true
  },
  htmlToMd: async (a) => htmlMd(htmlTree(String(a.html)), String(a.baseUrl), quietLang),
}
