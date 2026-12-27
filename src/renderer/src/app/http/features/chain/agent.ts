import { findNode, type HttpDoc } from '../../../../../../shared/http'
import { rowLabel, type ChainPlan, type StepMark } from '../../../../../../shared/httpChainPlan'

const FAILED_MAX = 20
const STEPS_MAX = 60
/** A run as it ended. */
export interface EndedRun {
  plan: ChainPlan
  steps: readonly StepMark[]
  total: number
  stopped?: string
}
/** A folder's run in words: all its steps when they are few, else what failed. */
export function chainText(doc: Pick<HttpDoc, 'items'>, run: EndedRun): string {
  const { plan, steps } = run
  const name = (id: string) => {
    const n = findNode(doc.items, id)
    return n?.type === 'request' ? `${n.method} ${n.name}` : id
  }
  const line = (s: StepMark) =>
    `${s.failed ? '✗' : '✓'} ${plan.rows ? `строка ${s.row + 1} (${rowLabel(plan.rows[s.row])}): ` : ''}${name(s.id)} → ${s.status ?? 'нет ответа'}${s.time === undefined ? '' : ` · ${s.time} мс`}${s.checks ? ` · проверки ${s.checks}` : ''}${s.tries > 1 ? ` · попыток ${s.tries}` : ''}${s.failed ? ` — ${s.failed}` : ''}`
  const failed = steps.filter((s) => s.failed)
  const few = steps.length <= STEPS_MAX
  const shown = few ? steps : failed.slice(0, FAILED_MAX)
  return [
    `Выполнено шагов: ${steps.length} из ${run.total}, упало: ${failed.length}${run.stopped ? `. ${run.stopped}` : ''}`,
    ...shown.map(line),
    !few && failed.length > FAILED_MAX ? `…ещё упавших: ${failed.length - FAILED_MAX}` : '',
    failed.length ? 'Ответ шага — http_history; ещё раз только упавшее — http_folder_run с failed' : '',
  ]
    .filter(Boolean)
    .join('\n')
}
