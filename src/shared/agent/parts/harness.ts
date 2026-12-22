import type { ReportState } from '../harness/constants'
import { TURN_MODES, type TurnMode } from '../harness/model'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS, type Rule } from '../spec/rules'
import { tag } from '../spec/text'

/**
 * A harness turn (the app leads the work: plan → steps → checks → review): the work's data (`harness/prompt` — where
 * the run stands, what this turn is for) and the protocol — how to plan, report, what never to do.
 */

const T = WITH_TOOLS
/** Harness turns: any, the ones of the work (a step, a fix), the ones that end with a report. */
const H = TURN_MODES
const H_WORK: readonly TurnMode[] = ['work', 'fix']
const H_REPORT: readonly TurnMode[] = ['work', 'fix', 'review']
/** What each state of a harness report means. */
const REPORT_SAID: Record<ReportState, string> = {
  continue: 'продолжаю, вызови снова',
  check: 'шаг сделан, запусти проверки',
  done: 'всё сделано',
  help: 'нужен человек (question — вопрос)',
}
const reportStates = Object.entries(REPORT_SAID)
  .map(([s, said]) => `${s} — ${said}`)
  .join('; ')

const HARNESS_RULES: readonly Rule[] = [
  { id: 'hr.loop', when: { harness: H }, text: 'Ход harness: приложение ведёт цикл «план → шаги → проверки → финальная проверка (если включена)» и само зовёт тебя снова. Ход — одно дело и отчёт; где работа — <run>, что сделать в этом ходе — <task>.' },
  { id: 'hr.send', when: { harness: H, access: T }, text: 'План отдавай инструментом harness_plan, отчёт хода — harness_report: ими ход и заканчивается.' },
  { id: 'hr.send-text', when: { harness: H, access: ['none'] }, text: 'План и отчёт — блоком ```harness в конце ответа с JSON: план {"steps":[…],"criteria":[…],"guides":[…],"checkGuides":[…]}, отчёт {"state":"…","note":"…","unmet":[…],"recheck":[…]}.' },
  { id: 'hr.study', when: { harness: ['plan'], access: T }, text: 'Перед планом разберись в задаче: документ и ссылки, база знаний (kb_search, kb_read, kb_related), память документа; задача о проекте на диске — прочитай его правила (CLAUDE.md, AGENTS.md, README).' },
  { id: 'hr.guides', when: { harness: ['plan'], access: T }, text: 'Инструкции, по которым строишь план, читай целиком: harness_guides_read.' },
  { id: 'hr.plan', when: { harness: ['plan'] }, text: 'План: steps — 3–8 крупных проверяемых шагов в порядке риска; criteria — конкретные проверяемые критерии приёмки; guides — id инструкций работы, checkGuides — финальной проверки.' },
  { id: 'hr.criteria', when: { harness: ['plan'] }, text: 'Критерию, который можно измерить (снимки, числа, состояние страницы, вывод команды), дай исполняемый блок заметки: path, block — его name=… латиницей, step — после какого шага проверять; снимки и вёрстку проверяет блок с готовой проверкой layout. Критерий без блока проверит только финальная проверка.' },
  { id: 'hr.no-test-step', when: { harness: ['plan'] }, text: 'Отдельный шаг «прогнать проверку / тест» не нужен: проверки после шага запускает приложение и отдаёт тебе результат.' },
  { id: 'hr.report', when: { harness: H_REPORT }, text: `Отчёт хода — state: ${reportStates}. recheck — значения проверки, в которых сомневаешься: заново прогонятся только они.` },
  { id: 'hr.one-step', when: { harness: H_WORK }, text: 'Один шаг за ход. Долгий прогон внутри хода не жди: закончи шаг и сообщи check.' },
  { id: 'hr.reruns', when: { harness: H_WORK }, text: 'Прошедшая и неизменённая проверка заново не запускается, блок с несколькими критериями гоняется раз, матрица значений повторяет только значения с изменившимися входами (код сценария, значение). Одну и ту же долгую проверку сам по кругу не гоняй.' },
  { id: 'hr.run-own', when: { harness: H_WORK, access: T }, text: 'Блок, который шаг создал или поменял, запусти (note_run) и прочитай результат до отчёта — кроме блоков-проверок критериев: их запускает harness.' },
  { id: 'hr.self', when: { harness: ['plan', 'work', 'fix'], access: T }, text: 'Приложением управляешь сам: заметки, компоненты, запуск блоков, браузер (page_look, browser_open; сценарии Playwright с browser=qvarch in=<браузер заметки> идут в отдельной странице с тем же входом — экран не нужен). Человек работает параллельно: не проси его что-то открыть, показать, нажать или не трогать.' },
  { id: 'hr.failed', when: { harness: H_WORK }, text: 'Упала проверка — сначала найди причину, потом правь; одно и то же исправление не повторяй.' },
  { id: 'hr.tty', when: { harness: H_WORK }, text: 'Команде нужен пароль или другой ответ человека (sudo на сервере) — не обходи: блок оболочки с флагом tty, человек вводит ответ в поле блока; блок-проверку отдай отчётом state=check — harness дождётся человека; свой блок ждёт ввода — state=help.' },
  { id: 'hr.help', when: { harness: H }, text: 'help — только когда без человека нельзя: нет доступа или данных, которые есть только у него, или решение вправе принять только он.' },
  { id: 'hr.checks-fixed', when: { harness: H }, text: 'Не меняй проверки и критерии, чтобы они прошли; проверка неверна — state=help.' },
  { id: 'hr.bounds', when: { harness: H }, text: 'Не обходи ограничения доступа: не ищи и не читай пароли, ключи, токены (.env, конфиги, ~/.ssh, история команд), не пользуйся найденными учётными данными, не отключай запрос пароля (sudo -n / -S, echo пароль | sudo), не обходи sudo, группы и права. Нет доступа — state=help.' },
  { id: 'hr.recon', when: { harness: H }, text: 'Не разведывай сервер сверх задачи: не сканируй файловую систему (find /, чужие домашние папки), не заводи для этого отдельные заметки.' },
  { id: 'hr.work-rules', when: { harness: H, workRules: true }, text: '<work-rules> — правила этой работы от человека: соблюдай их, как его слова в чате.' },
  { id: 'hr.review', when: { harness: ['review'] }, text: 'Финальная проверка: ты — проверяющий со свежим взглядом, по инструкциям проверки. Судишь только критерии из <run> — выполнен ли каждый, по данным (результаты блоков, документ); новых требований не добавляй, заново ничего не запускай.' },
  { id: 'hr.verdict', when: { harness: ['review'] }, text: 'Все критерии выполнены — done (пожелания — в note, работу не задерживают). Какой-то нет — continue, unmet — их номера, в note по каждому: что не так и что сделать. Работа верна, но сомнительны отдельные значения проверки — continue, recheck — эти значения. Вернуть работу можно один раз; дальше решает человек.' },
]

export const part: ContextPart = {
  tag: 'harness',
  // (said by `harness/prompt`)
  inner: ['run', 'task', 'work-rules', 'guides', 'guides-chosen', 'goal', 'steps', 'criteria', 'limits', 'last-report', 'person-said-meanwhile'],
  side: 'system',
  order: 90,
  rules: HARNESS_RULES,
  say: ({ p }) => (p.harness ? tag('harness', p.harness.text, { mode: p.harness.mode }) : ''),
}
