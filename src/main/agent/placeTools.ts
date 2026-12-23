import type { McpTool } from '../mcp'
import { listingText } from '../../shared/agent/places'
import { findInPlace, listPlace, pathInRoots, readPlaceText } from './placeFiles'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import { OFFSET } from '../tools/toolArgs'

const str = (v: unknown) => (typeof v === 'string' ? v : '')

/**
 * The computer's folders given to a chat (its places), read by its agent: listed, a file read in parts, files found by
 * name. Only inside them (by their real paths), nothing written; given to the owner's calls only.
 */
export function placeTools(roots: readonly string[]): McpTool[] {
  const where = roots.join('; ')
  return [
    {
      name: 'fs_list',
      atHand: true,
      access: 'read',
      areas: ['core'],
      description: toolDoc({ does: `Содержимое папки компьютера, открытой этому чату (${where})`, returns: 'файлы и папки (папки помечены «/»)', rules: ['places.read'] }),
      inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'Путь папки (относительный — от первой папки чата); пусто — сама папка' } } },
      run: async (a) => {
        const dir = await pathInRoots(str(a.path) || roots[0], roots)
        const { entries, more } = await listPlace(dir)
        return listingText(dir, entries, more)
      },
    },
    {
      name: 'fs_read',
      atHand: true,
      access: 'read',
      areas: ['core'],
      description: toolDoc({ does: 'Прочитать текстовый файл из папки чата по частям (двоичные и очень большие не читаются)', returns: 'часть текста и откуда читать дальше', rules: ['places.read'] }),
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, offset: OFFSET }, required: ['path'] },
      run: async (a) => readPlaceText(await pathInRoots(str(a.path), roots), typeof a.offset === 'number' ? a.offset : 0),
    },
    {
      name: 'fs_find',
      atHand: true,
      access: 'read',
      areas: ['core'],
      description: toolDoc({
        does: 'Найти файлы и папки по имени в папке чата и глубже (.git и node_modules по пути не просматриваются — в установленном пакете ищи с path внутри него)',
        returns: 'пути, ближние первыми',
        rules: ['places.read'],
      }),
      inputSchema: { type: 'object', properties: { pattern: { type: 'string', description: 'Часть имени или шаблон (*.ts, README*)' }, path: { type: 'string', description: 'Где искать; пусто — вся папка чата' } }, required: ['pattern'] },
      run: async (a) => {
        const root = await pathInRoots(str(a.path) || roots[0], roots)
        const { found, cut } = await findInPlace(root, str(a.pattern))
        if (!found.length) return `Ничего не найдено в ${root}`
        return [`${root}:`, ...found, ...(cut ? ['… (поиск остановлен: найдено или просмотрено слишком много — уточните шаблон или папку)'] : [])].join('\n')
      },
    },
  ]
}
