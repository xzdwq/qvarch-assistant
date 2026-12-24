import type { RunTrigger } from '../../../shared/cronJobs'
import { resolveWiki } from '../../../shared/vault'
import { TRIGGER_NAME } from '../../domain/blockInfo'
import { noteName } from '../../domain/notePaths'
import type { BlockRunner } from '../../engine/blockRunner'
import { noteSource } from '../../engine/noteSource'
import { tookText } from '../../engine/reportText'
import { runAll, stopRunAllOf } from '../../engine/runNote'
import { noteRun, saveRunsSoon } from '../../engine/runStore'
import type { NoteRun } from '../../engine/runTypes'
import { valuesObject, valuesOf, valuesRefusal } from './model'

/** The notes run for a block now (its run's slot → the note), what «Стоп» stops. */
const going = new Map<string, NoteRun>()

/**
 * «Значения заметки»: another note run as «Выполнить всё» does (by `run: all` — its text is never changed, only its
 * results) or its last results taken as they are; its values published under the block's name as one object. A note
 * asking for one whose run asks for it — refused (a cycle would wait for itself).
 */
export const runner: BlockRunner = {
  async run({ env, item }) {
    const t0 = performance.now()
    const s = valuesOf(item.body)
    const done = (error?: string, value?: Record<string, unknown>) => {
      env.recordRun(item.key, { state: error ? 'error' : 'ok', at: Date.now(), ms: performance.now() - t0, ...(error ? { error } : { value, hasValue: true }) })
      saveRunsSoon(env.notePath)
      return !error
    }
    env.recordRun(item.key, { state: 'run', at: Date.now() })
    if (!s.from) return done('Укажите заметку: from: [[Имя заметки]]')
    const src = noteSource()
    if (!src) return done('Заметки недоступны')
    const path = resolveWiki(s.from, [...src.files()])
    if (!path) return done(`Заметки «${s.from}» нет`)
    const trigger = env.values()[TRIGGER_NAME] as RunTrigger | undefined
    const via = trigger?.via ?? []
    const refused = valuesRefusal(path, env.notePath, via)
    if (refused) return done(refused)
    await src.loadRuns(path)
    // (the note's runs object: it follows a rename while the note runs)
    const from = noteRun(path)
    if (s.run === 'all') {
      const slot = env.runSlot(item.key)
      going.set(slot, from)
      try {
        // (what started this run goes on: by hand, by the AI, by a schedule — the chain of notes asking grows)
        await runAll(path, await src.text(path), { by: trigger?.by ?? 'hand', at: Date.now(), ...(trigger?.who ? { who: trigger.who } : {}), via: [...via, env.notePath] })
      } finally {
        if (going.get(slot) === from) going.delete(slot)
      }
      const failed = from.all?.error
      if (failed) return done(`Заметка «${noteName(path)}» выполнилась с ошибкой: ${failed}`)
    }
    const value = valuesObject(from.ctx)
    if (!Object.keys(value).length) return done(`В заметке «${noteName(path)}» нет значений — ${s.run === 'last' ? 'она ещё не выполнялась (run: all — выполнить её)' : 'её блоки ничего не дают'}`)
    if (item.info.name) env.publish(item.info.name, value, 'values', item.key)
    return done(undefined, value)
  },
  stop(env, key) {
    const from = going.get(env.runSlot(key))
    if (from) stopRunAllOf(from)
  },
  resultOf: (run) => (run.hasValue ? run.value : undefined),
  reportHeadline: (r) => `${r.state === 'error' ? 'ошибка' : r.state === 'run' ? 'выполняется' : `значений: ${Object.keys((r.value as object | undefined) ?? {}).length}`}${tookText(r.ms)}`,
  // (the names taken — what the blocks after it read: {{ имя.<значение>… }})
  reportDetails: (r, { info }) => (r.hasValue && r.value ? [`Значения: ${Object.keys(r.value as object).map((k) => `${info.name ?? '…'}.${k}`).join(', ')}`] : []),
}
