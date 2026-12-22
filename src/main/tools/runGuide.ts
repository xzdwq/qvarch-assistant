import { runGuide } from '../../notebook/blocks/runGuide'

/** How a task is worked through in notes — the app's tools in their order (the blocks themselves — the registry's guide). */
const TASK_FLOW = [
  '## Как работать с задачей',
  '1. jira_issue(key) — прочитай задачу (описание, критерии).',
  '2. task_folder(key) — папка задачи (создастся, если нет); все документы и тесты — в ней. Новые тесты — новые заметки в этой папке, существующие — дополняй.',
  '3. work_track(key) — отметь время; вызывай снова по ходу работы (продлит запись).',
  '4. Заметка: заголовок, описание что проверяем, данные (config, моки), блоки HTTP / кода / Playwright с понятными именами и step(), в конце блок отчёта (```ts run name=report```, собирает итог из runs) и текст «## Заключение».',
  '5. note_run(path) → прочитай отчёт → исправь упавшее (локаторы, ожидания) → снова note_run.',
  '6. Напиши заключение в заметку (note_edit append): что проверено, что прошло, что упало и почему, что осталось.',
].join('\n')

/** What the `qvarch_guide` tool tells an agent: the blocks (from the registry), then the way through a task. */
export const qvarchGuide = (): string => `${runGuide()}\n\n${TASK_FLOW}`
