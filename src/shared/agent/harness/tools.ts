import { toolDoc } from '../spec/toolDoc'
import { REPORT_STATES } from './constants'
import { CHECK_EXPECTS } from './report'

/** A check's note (said in the schema: the full path, as the turn's document is given). */
const CHECK_PATH = { type: 'string', description: 'Заметка с блоком: полный путь от корня блокнота (как в строке «Документ (…)»), например папка/Имя.md' }
const CHECK_BLOCK = { type: 'string', description: 'Имя исполняемого блока (его name=): Playwright, HTTP, SQL, код — приложение само запустит его; блока ещё нет — создашь на своём шаге' }
const CHECK_EXPECT = {
  type: 'string',
  enum: [...CHECK_EXPECTS],
  description: 'complete — тест должен пройти до конца, найденные им дефекты — его результат (тест на поиск дефектов); не дан — проверка должна пройти',
}

/** The harness's tools as the model is told of them (main serves them in a harness turn). */
export const HARNESS_GUIDES_TOOL = {
  name: 'harness_guides_read',
  atHand: true,
  description: toolDoc({ does: 'Прочитать инструкции по видам задач из каталога <guides> по их id', returns: 'тексты инструкций' }),
  inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
}
export const HARNESS_PLAN_TOOL = {
  name: 'harness_plan',
  atHand: true,
  description: toolDoc({ does: 'Harness: дать план работы — шаги, критерии приёмки и инструкции' }),
  inputSchema: {
    type: 'object',
    properties: {
      guides: { type: 'array', items: { type: 'string' }, description: 'Инструкции для работы (id из каталога)' },
      checkGuides: { type: 'array', items: { type: 'string' }, description: 'Инструкции для финальной проверки (id из каталога)' },
      steps: { type: 'array', items: { type: 'string' }, description: 'Шаги по порядку' },
      criteria: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            path: CHECK_PATH,
            block: CHECK_BLOCK,
            step: { type: 'number', description: 'После какого шага проверять впервые (дальше — и после следующих, пока не пройдёт); не дан — только в финале' },
            expect: CHECK_EXPECT,
          },
          required: ['text'],
        },
      },
    },
    required: ['steps', 'criteria'],
  },
}
export const HARNESS_REPORT_TOOL = {
  name: 'harness_report',
  atHand: true,
  description: toolDoc({ does: 'Harness: отчёт в конце хода — как идёт работа' }),
  inputSchema: {
    type: 'object',
    properties: {
      state: { type: 'string', enum: [...REPORT_STATES], description: 'continue — продолжаю; check — шаг сделан, запусти проверки; done — всё сделано; help — нужен человек (question)' },
      step: { type: 'number', description: 'Номер шага (с 1), над которым работал' },
      note: { type: 'string', description: 'Что сделано, коротко' },
      question: { type: 'string', description: 'Вопрос человеку (state=help)' },
      unmet: { type: 'array', items: { type: 'number' }, description: 'Финальная проверка: номера невыполненных критериев плана (только они возвращают работу)' },
      recheck: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Значения проверок (подписи или сами значения матрицы), результат которых вызывает сомнение: следующая проверка прогонит заново только их, остальные значения с теми же входными данными берутся из прошлого прогона',
      },
      checks: {
        type: 'array',
        description: 'Привязать критерий к блоку, который ты написал (если в плане имя было другим или блока не было); проверки, что были до начала работы, перепривязать нельзя',
        items: { type: 'object', properties: { criterion: { type: 'number' }, path: CHECK_PATH, block: CHECK_BLOCK, expect: CHECK_EXPECT }, required: ['criterion', 'path', 'block'] },
      },
    },
    required: ['state', 'note'],
  },
}
