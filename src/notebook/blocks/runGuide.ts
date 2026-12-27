import { ALL_BLOCK_SPECS } from './specs'
import { componentCatalog, type ComponentEntry } from './catalog'
import type { BlockSpec } from '../domain/blockSpec'

/** What every runnable block shares: values between blocks, the order of a run, hidden values, accumulating. */
const RUN_BASICS = [
  '# Исполняемые заметки Qvarch — как писать',
  '',
  'Заметка — Markdown. Исполняемые блоки — fenced-блоки с информационной строкой. Всё, что блок вернул, публикуется в контекст заметки под его именем (name=…) и доступно:',
  '- в тексте и в HTTP-запросах: {{ имя.путь }} — например {{ user.body.email }}, {{ items.length }}, {{ resp.headers["content-type"] }};',
  '- в коде (JS/TS, Playwright) — как обычная переменная (user.body.email).',
  'Блоки выполняются сверху вниз («Выполнить всё» / note_run); первая ошибка останавливает прогон, кроме блоков с флагом soft.',
  'Скрытые значения: hide в строке блока — всё, что он даёт, скрыто от ИИ; hide=password,body.token,*.email — только эти поля (слово без точки — поле на любой глубине, с точкой — путь от корня значения, индексы массивов не пишутся). Вместо значения ты видишь ‹скрыто›, ключи — как есть. Блок с hide, который ты не меняешь, оставляй в тексте как прочитал — настоящие значения вернутся сами.',
  '',
  '## Накопление по ходу выполнения: emit',
  'Когда значение получается постепенно (поток fetch, страницы API, шаги сценария, проходы цикла), не собирай его в массив до конца и не перезаписывай set() — копи в переменную заметки по ходу: она видна и растёт сразу (блок «Значение», шаблоны).',
  "- emit('items', x) — список (порция — элемент), emit.text('log', s) — текст (порции склеиваются), emit.merge('stats', { k: v }) — объект (дополняется ключами). У переменной один способ; другой — ошибка сразу. set() и emit() в одно имя не смешивай.",
  '- Есть в коде, Playwright и в заголовке цикла. Блоки одного прогона (и параллельные проходы цикла) добавляют в одну переменную — ничего не теряется, порядок порций одного блока сохраняется.',
  '- Каждый прогон начинает переменную заново. keep=N в строке блока (или в начале цикла: <!-- qa:loop keep=N -->) — продолжать с прошлого прогона, хранить последние N элементов (текст — строк). Так копится история по расписанию.',
  '- Предел — 16 МБ на переменную за прогон: больше — ошибка «переполнение» (большие данные пиши в файл). Прогон остановлен или упал — накопленное сохраняется с пометкой «частично».',
  '',
  '## Запуск по новому значению: on',
  'on=ws в строке любого выполняемого блока — он запускается сам каждый раз, когда выполнение блока дало новое значение ws (несколько — on=a,b). Его результат так же запускает блоки с on=<его имя> — цепочка.',
  '```js run name=price on=ws',
  'const p = Number(ws.message.data.c)',
  "emit('prices', { price: p })",
  'return p',
  '```',
  '- Поток http (SSE, WebSocket): запуск на каждое пришедшее сообщение, по одному и по порядку; ws.message — это сообщение, ws.body — все до него. emit копит весь поток в одну переменную (keep=N — и между запусками).',
  '- «Выполнить всё» такой блок отдельно не запускает, но ждёт, пока обработается всё пришедшее. На одно изменение блок выполняется не больше раза — зацикливания нет. skip — выключить автозапуск. В цикле on не действует.',
  '- Правка данных и таблиц в тексте заметки блоки не запускает.',
].join('\n')

/** A kind told with the runnable ones: it runs, gives a value with no run, or takes part in a run. */
export const ofRun = (s: BlockSpec) => !!(s.runnable || s.publishWithoutRun || ('inRun' in s.ai && s.ai.inRun))
const RUN_KINDS = new Set<string>(ALL_BLOCK_SPECS.filter(ofRun).map((s) => s.kind))

const section = (c: ComponentEntry) => [`## ${c.title} (${c.kind})`, c.guide ?? c.sample ?? ''].join('\n')

/**
 * The guide to runnable notes (`qvarch_guide`) — from the block registry: what every block shares, then each kind
 * that takes part in a run, then the other components by name (each in full — `note_components`).
 */
export function runGuide(): string {
  const all = componentCatalog()
  const others = all.filter((c) => !RUN_KINDS.has(c.kind))
  return [
    RUN_BASICS,
    ...all.filter((c) => RUN_KINDS.has(c.kind)).map(section),
    `## Другие компоненты (не выполняются)\n${others.map((c) => `${c.kind} — ${c.title}`).join(', ')}. Как писать каждый — note_components kind=…`,
  ].join('\n\n')
}
