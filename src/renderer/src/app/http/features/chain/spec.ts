import { toolDoc } from '../../../../../../shared/agent/spec/toolDoc'
import { allRequests, DEFAULT_STOP_ON } from '../../../../../../shared/http'
import { CHAIN_LIMITS, DEFAULT_RETRY_ON, parseRows } from '../../../../../../shared/httpChainPlan'
import { FOLDER_REF } from '../../agentArgs'
import type { HttpFeature } from '../../httpFeature'

const number = (max: number) => ({ type: 'number', description: `0…${max}` })
/** The table given: a text as it is, a list of objects — as JSON; one that cannot be read is told at once. */
function tableOf(v: unknown): string {
  const text = typeof v === 'string' ? v : JSON.stringify(v, null, 2)
  if (text.trim()) parseRows(text)
  return text
}

/** A folder's requests run in order: over a data table, with tries of a failed step, the failed ones again. */
export const spec: HttpFeature = {
  order: 80,
  label: 'Прогон папки',
  words: ['прогон папки', 'прогон', 'runner', 'chain', 'цепочка запросов'],
  about: 'запросы папки по порядку: остановка, таблица данных, повторы, перезапуск упавших',
  folderTabs: [{ id: 'chain', order: 10, label: 'Прогон', count: (f) => allRequests(f.children).length }],
  ai: {
    guide: `Папка запускается сверху вниз, со вложенными; переменные, заданные скриптом одного запроса, видят следующие. Настройка — поля http_folder_save, запуск — http_folder_run.
- stopOn — на чём останавливаться: error (нет ответа, ошибка скрипта), check (проверка не прошла), 4xx, 5xx, свои коды «401, 400-404»; пусто — никогда. По умолчанию «${DEFAULT_STOP_ON}».
- data — таблица: CSV (первая строка — имена) или JSON-список объектов, до ${CHAIN_LIMITS.rows} строк. Папка проходит целиком на каждую строку, значения строки — {{переменные}} важнее всех прочих. rowsGoOn true — остановка заканчивает только свою строку. Пустой data — без таблицы.
- retries (до ${CHAIN_LIMITS.retries}), retryWait (с, до ${CHAIN_LIMITS.waitSec}), retryOn (как stopOn, по умолчанию «${DEFAULT_RETRY_ON}») — повторить упавший шаг. С check так ждут готовности: проверка поля + повторы. Повтор POST может создать запись дважды — не включай без нужды.
- http_folder_run с failed: true — только упавшее в последнем прогоне: у таблицы — её строки целиком, без таблицы — упавшие запросы.`,
    folder: {
      fields: {
        stopOn: { type: 'string' },
        data: { description: 'Таблица: CSV или список объектов' },
        rowsGoOn: { type: 'boolean' },
        retries: number(CHAIN_LIMITS.retries),
        retryWait: number(CHAIN_LIMITS.waitSec),
        retryOn: { type: 'string' },
      },
      apply: (f, a) => {
        if (a.stopOn !== undefined) f.stopOn = String(a.stopOn)
        const run = { ...f.run }
        if (a.data !== undefined) {
          run.data = tableOf(a.data)
          run.dataOn = !!run.data.trim()
        }
        if (a.rowsGoOn !== undefined) run.rowsGoOn = !!a.rowsGoOn
        if (a.retries !== undefined) run.retries = Number(a.retries) || 0
        if (a.retryWait !== undefined) run.retryWait = Number(a.retryWait) || 0
        if (a.retryOn !== undefined) run.retryOn = String(a.retryOn)
        if (Object.keys(run).length) f.run = run
      },
      tell: (f) => {
        const r = f.run
        const rows = r?.dataOn && r.data?.trim() ? `; таблица данных: строк ${r.data.trim().startsWith('[') ? 'в JSON' : r.data.trim().split('\n').length - 1}${r.rowsGoOn ? ', остановка — только строки' : ''}` : ''
        return `Прогон: остановка на «${f.stopOn ?? DEFAULT_STOP_ON}»${rows}${r?.retries ? `; повторов ${r.retries} через ${r.retryWait ?? 0} с на «${r.retryOn ?? DEFAULT_RETRY_ON}»` : ''}`
      },
    },
    tools: [
      {
        name: 'http_folder_run',
        access: 'run',
        risk: 'asks',
        description: toolDoc({ does: 'Запустить папку раздела HTTP: её запросы по порядку, с таблицей данных и повторами, если они заданы', returns: 'отчёт: шаги с итогами, что упало и почему', rules: ['http.protected'] }),
        inputSchema: { type: 'object', properties: { folder: FOLDER_REF, failed: { type: 'boolean', description: 'Только упавшее в последнем прогоне' } }, required: ['folder'] },
      },
    ],
  },
}
