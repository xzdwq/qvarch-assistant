import { randomUUID } from 'node:crypto'
import { formSpec } from '../../../shared/extensions/extForm'
import { parseDayKey } from '../../../shared/tracker/aiBlocks'
import { noteArg } from '../../tools/toolArgs'
import { fieldsOf, textArg, type AppMethod } from '../appHost'

/** The app's windows for an extension: a form the person answers, a word from the system, a place shown. */
export const actions = {
  form: async (h, from, raw) => {
    const spec = formSpec(raw)
    const seen = h.tellAway(spec.title, `${from.name} ждёт ответа`)
    const ask = randomUUID()
    try {
      return await h.askPerson('extForm', { extId: from.extId, name: from.name, spec, ask }, from.signal)
    } catch (e) {
      // (its background gone, a day passed: nobody waits for the form's answer)
      void h.ui('extFormGone', { extId: from.extId, ask }).catch(() => undefined)
      throw e
    } finally {
      seen()
    }
  },
  notify: (h, from, text) => h.notify(from.name, textArg(text, 'text', 1000)),
  open: async (h, _from, raw) => {
    const to = fieldsOf(raw)
    const target = to.note ? { section: 'notebook', target: { note: noteArg(h.tree, to.note) } } : { section: 'work', target: { day: parseDayKey(textArg(to.day, 'note или day')) } }
    await h.ui('navigate', target)
  },
} satisfies Record<string, AppMethod>
