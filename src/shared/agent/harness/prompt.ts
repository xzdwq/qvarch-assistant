import { HARNESS_WRAP_UP, REVIEWER_OFF } from './constants'
import { guideCatalog, guidesText, type HarnessGuide } from './guides'
import { checkMet } from './failures'
import { currentStep, type HarnessRun, type HarnessTold, type TurnMode } from './model'
import { listLines, parts, tag } from '../spec/text'

/**
 * What a harness turn is told besides the chat's own: the data of the work in tags — the catalog of instructions (the
 * plan), the chosen ones' texts, the note's rules of the work, where the run stands (`<run>`), what this turn is for
 * (`<task>`). The protocol itself — how to plan, report, what never to do — is the rules of the `<harness>` part
 * (`parts/harness.ts`, `hr.*`), chosen by the turn's mode.
 */

const STEP_MARK = { todo: '○', doing: '◐', done: '✓', failed: '✗' } as const
const minutesLeft = (run: HarnessRun, now: number) => Math.max(0, Math.round(run.limits.minutes - (now - run.startedAt) / 60_000))

/**
 * The plan without a final review: a criterion with no block of its own is checked by no one — said when the plan is
 * made (give it a block) and at the work's end (its data in the report). None — a review there, or every one has a block.
 */
function unchecked(run: HarnessRun, mode: 'plan' | 'work'): string {
  if (run.reviewer !== REVIEWER_OFF) return ''
  if (mode === 'plan') return ' В этом прогоне финальной проверки нет: критерий без блока-проверки не проверит никто — каждому, который можно измерить (снимки, числа, состояние страницы, вывод команды), дай блок (path, block).'
  const ids = run.criteria.filter((c) => !c.check).map((c) => c.id)
  return ids.length ? ` Финальной проверки нет: критерии ${ids.join(', ')} без блока — перед done приведи по каждому данные (результат блока, строку документа); чего нет — так и скажи, не засчитывай.` : ''
}

/** Each kind of turn — what it is for (how — the rules of its mode). */
const MODE_TASK: Record<TurnMode, (run: HarnessRun) => string> = {
  plan: (run) =>
    (run.go
      ? 'Этап: ПЛАН — уточнение. Человек нажал «Начать», поменяв инструкции и / или написав замечания. Текущий план им уже соответствует — отдай его как есть; нет — поправь только то, что требуется, его правки шагов и критериев сохрани; guides и checkGuides — как выбрал человек. Работа начнётся сразу.'
      : run.pinned
        ? 'Этап: ПЛАН. Человек сам выбрал инструкции (<guides-chosen>) — строй план по ним, guides и checkGuides дай те же. Работу не начинай.'
        : 'Этап: ПЛАН. Разберись в задаче, выбери из <guides> только подходящие инструкции, прочитай их и строй план по ним (guides и checkGuides — их id). Работу не начинай.') + unchecked(run, 'plan'),
  work: (run) => {
    const i = currentStep(run)
    return `Этап: РАБОТА. Текущий шаг ${i + 1}: «${run.steps[i]?.title ?? ''}». Сделай его и отчитайся (check — шаг готов к проверке; done — всё сделано).${unchecked(run, 'work')}`
  },
  fix: (run) => `Этап: ИСПРАВЛЕНИЕ. Не прошло:\n${run.fix ?? ''}\nРазберись в причине, исправь, потом отчёт check (или done).`,
  review: () => 'Этап: ФИНАЛЬНАЯ ПРОВЕРКА. Суди критерии из <run> (правила hr.review, hr.verdict).',
}

/** Whose instructions the chosen ones are, by the turn. */
const CHOSEN_FOR: Record<TurnMode, string> = { plan: 'работа и проверка', work: 'работа', fix: 'работа', review: 'проверка' }
/** The instructions a turn is given: the catalog to choose from (the plan), the chosen ones' texts (work, the check). */
export function guidesPart(run: HarnessRun, mode: TurnMode, guides: readonly HarnessGuide[]): string {
  const chosen = mode === 'review' ? (run.guides?.check ?? []) : mode === 'plan' ? (run.pinned ? [...(run.guides?.work ?? []), ...(run.guides?.check ?? [])] : []) : (run.guides?.work ?? [])
  const { text, missing } = guidesText(chosen, guides)
  return parts(
    mode === 'plan' && !run.pinned && tag('guides', guideCatalog(guides)),
    tag('guides-chosen', parts(text, missing.length && `(Инструкций ${missing.join(', ')} больше нет или они выключены — работай без них.)`), { for: CHOSEN_FOR[mode] }),
  )
}

/** A criterion's state as the turn reads it (its check's result, or who checks it). */
function criterionState(run: HarnessRun, c: HarnessRun['criteria'][number]): string {
  if (!c.check) return run.reviewer === REVIEWER_OFF ? 'без блока проверки — подтверди данными в отчёте' : 'проверит финальная проверка'
  if (!c.result) return 'не проверялся'
  if (c.result.missing) return `блока ещё нет — создай его (name=${c.check.block}) или привяжи свой блок: harness_report checks`
  if (c.result.ok) return 'проходит'
  if (checkMet(c)) return 'прогнан до конца, найдены дефекты — это результат теста (критерий выполнен)'
  if (c.result.findings) return 'проверка нашла дефекты (если цель теста — их поиск, это результат: поставь критерию expect=complete через harness_report checks)'
  return 'не проходит'
}

/** Where the run stands (`<run>`: the goal, steps, criteria with their checks' results, limits, the person's words) and what this turn is for (`<task>`). */
export function harnessBrief(run: HarnessRun, mode: TurnMode, now: number): string {
  const steps = run.steps.map((s, i) => `${STEP_MARK[s.state]} ${i + 1}. ${s.title}${s.note ? ` — ${s.note.split('\n')[0].slice(0, 200)}` : ''}`).join('\n')
  const criteria = run.criteria
    .map((c) => {
      const when = !c.check ? '' : c.step ? `, с шага ${c.step}` : ', в финале'
      return `${c.id}. ${c.text}${c.check ? ` [${c.check.block} в ${c.check.path}${when}]` : ''} — ${criterionState(run, c)}`
    })
    .join('\n')
  const wrap = now - run.startedAt >= run.limits.minutes * 60_000 * HARNESS_WRAP_UP ? ' Время почти вышло: закончи текущий шаг, новый не начинай.' : ''
  const at = parts(
    tag('goal', run.goal),
    tag('steps', steps),
    tag('criteria', criteria),
    tag('limits', `Итерация ${run.iteration - run.iterBase + 1} из ${run.limits.iterations}, осталось ~${minutesLeft(run, now)} мин.${wrap}`),
    mode !== 'review' && run.lastNote && tag('last-report', run.lastNote.slice(0, 600)),
    tag('person-said-meanwhile', listLines(run.hints)),
  )
  return parts(tag('run', at), tag('task', MODE_TASK[mode](run), { mode }))
}

/** Everything a harness turn is told besides the chat's own: the instructions, the note's rules, the brief. */
export function harnessSystem(o: { run: HarnessRun; mode: TurnMode; now: number; guides: readonly HarnessGuide[]; docRules?: string }): HarnessTold {
  const text = parts(guidesPart(o.run, o.mode, o.guides), o.docRules && tag('work-rules', o.docRules), harnessBrief(o.run, o.mode, o.now))
  return { mode: o.mode, text, workRules: !!o.docRules }
}

/** The line a harness turn is asked by (in the discussion, where a person's question stands). */
export const HARNESS_ASK: Record<TurnMode, string> = {
  plan: 'Harness: составь план по цели (сводка — в <harness>)',
  work: 'Harness: продолжай работу по плану (сводка — в <harness>)',
  fix: 'Harness: исправь то, что не прошло проверку (сводка — в <harness>)',
  review: 'Harness: финальная проверка критериев (сводка — в <harness>)',
}
