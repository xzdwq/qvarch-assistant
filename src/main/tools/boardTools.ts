import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { noteArg, opt, str } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { BOARD_EXT, isBoard, parseBoard, serializeBoard } from '../../shared/whiteboard'
import { boardText, drawOnBoard, eraseFromBoard, paperSaid, SHAPES_SAID, textsOf, type DrawAsk } from '../../shared/whiteboard/agentBoard'

/** A board's path as the schema says it. */
const BOARD_PATH = { type: 'string', description: `Путь доски от корня блокнота: папка/Имя${BOARD_EXT}` } as const
/** A board that must be there (the extension may be left out). */
const boardArg = (c: ToolCtx, v: unknown): string => {
  const p = str(v, 'path', 1000)
  return noteArg(c.tree, isBoard(p) ? p : `${p}${BOARD_EXT}`)
}
/** A board read, changed and written back through the window (a board open there takes the change at once). */
async function changeBoard(c: ToolCtx, path: string, change: (text: string) => string): Promise<void> {
  const text = await c.ui<string>('read', { path })
  await c.ui('write', { path, text: change(text), quiet: true })
}

/** The notebook's boards: made, read, drawn on by the agent (schemes, sketches, pictures). */
export const toolModule: ToolModule = {
  area: 'notebook', about: 'доски: схемы и рисунки',
  tools: boardTools,
  rules: [
    {
      id: 'nb.board',
      text: 'Схему, эскиз, процесс, архитектуру, которые просят нарисовать, рисуй на доске: board_create → board_draw (фигуры с подписями, стрелки, текст, картинки), в заметку — блок ```board с её path; перед правкой готовой доски — board_read. Цвета — под бумагу доски (её называют ответы инструментов); подписи, которые board_draw назвал непоместившимися, перерисуй в фигурах нужного размера.',
    },
  ],
}

export function boardTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'board_create',
      access: 'write',
      description: toolDoc({ does: 'Создать пустую доску в папке блокнота (фон — тот, что человек выбирал последним)', returns: 'путь доски и её бумага (тёмная — рисовать светлым)' }),
      inputSchema: { type: 'object', properties: { folder: { type: 'string', description: 'Папка ("" — корень)' }, name: { type: 'string' } }, required: ['name'] },
      run: async (a) => {
        // (made by the window — as the person's own board is: with the background picked last)
        const path = await c.ui<string>('boardNew', { dir: opt(a.folder) ?? '', name: str(a.name, 'name', 150) })
        await c.ui('refresh', {})
        return `Создана доска: ${path}\n${paperSaid(parseBoard(await c.ui<string>('read', { path })))}`
      },
    },
    {
      name: 'board_read',
      access: 'read',
      description: toolDoc({ does: 'Что на доске', returns: 'элементы строкой каждый (id, вид, место, размер; штрихи от руки — числом) и занятая область' }),
      inputSchema: { type: 'object', properties: { path: BOARD_PATH }, required: ['path'] },
      run: async (a) => boardText(parseBoard(await c.ui<string>('read', { path: boardArg(c, a.path) }))),
    },
    {
      name: 'board_draw',
      access: 'write',
      description: toolDoc({
        does: 'Нарисовать на доске: фигуры (с подписью внутри), линии и стрелки от точки до точки, текст, картинки хранилища; координаты — единицы доски, y вниз',
        returns: 'id добавленного — по элементу; бумага; подписи, которые не поместились в свои фигуры (с нужным размером — перерисовать: board_erase + board_draw)',
        rules: ['nb.board'],
      }),
      inputSchema: {
        type: 'object',
        properties: {
          path: BOARD_PATH,
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shape: { type: 'string', description: `Фигура: ${SHAPES_SAID}` },
                text: { type: 'string', description: 'Подпись фигуры или текст сам по себе (без shape)' },
                image: { type: 'string', description: 'Картинка: .images/… из media_add' },
                x: { type: 'number' },
                y: { type: 'number' },
                w: { type: 'number', description: 'Ширина (фигура — 160, картинка — 320)' },
                h: { type: 'number', description: 'Высота (фигура — 80, картинка — 240)' },
                to: { type: 'array', items: { type: 'number' }, description: 'line / arrow / arrow2: второй конец [x, y]' },
                color: { type: 'string', description: 'Цвет линии и текста (#rrggbb); на тёмной бумаге — светлый' },
                fill: { type: 'string', description: 'Заливка фигуры (#rrggbb); на тёмной бумаге — тёмная (текст на ней светлый)' },
                dash: { type: 'boolean', description: 'Пунктир' },
                size: { type: 'number', description: 'Размер текста (20)' },
              },
              required: ['x', 'y'],
            },
          },
        },
        required: ['path', 'items'],
      },
      run: async (a) => {
        const path = boardArg(c, a.path)
        const asks = Array.isArray(a.items) ? (a.items as DrawAsk[]) : []
        if (!asks.length) throw new Error('Нужен items — что нарисовать')
        const board = parseBoard(await c.ui<string>('read', { path }))
        // (the texts measured by the window in the board's font; the ink that shows on this paper)
        const texts = textsOf(asks)
        const look = await c.ui<{ boxes: Array<{ w: number; h: number }>; ink: string }>('boardLook', { texts, paper: board.bg.color })
        const boxes = new Map(texts.map((t, i) => [`${t.size}\n${t.text}`, look.boxes[i]]))
        const r = drawOnBoard(board, asks, { ink: look.ink, measure: (text, size) => boxes.get(`${size}\n${text}`) ?? { w: 0, h: 0 } })
        await c.ui('write', { path, text: serializeBoard(r.board), quiet: true })
        return [
          `Нарисовано на ${path}:`,
          ...r.ids.map((list, i) => `${i + 1}. ${list.join(', ')}`),
          paperSaid(r.board),
          ...(r.tight.length ? ['Не помещаются подписи:', ...r.tight] : []),
        ].join('\n')
      },
    },
    {
      name: 'board_erase',
      access: 'write',
      description: toolDoc({ does: 'Убрать элементы доски по их id', returns: 'сколько убрано; каких id нет' }),
      inputSchema: { type: 'object', properties: { path: BOARD_PATH, ids: { type: 'array', items: { type: 'string' }, description: 'id из board_read / board_draw' } }, required: ['path', 'ids'] },
      run: async (a) => {
        const path = boardArg(c, a.path)
        const ids = Array.isArray(a.ids) ? a.ids.map(String) : []
        let missing: string[] = []
        await changeBoard(c, path, (text) => {
          const r = eraseFromBoard(parseBoard(text), ids)
          missing = r.missing
          return serializeBoard(r.board)
        })
        return `Убрано: ${ids.length - missing.length}${missing.length ? `; нет таких: ${missing.join(', ')}` : ''}`
      },
    },
  ]
}
