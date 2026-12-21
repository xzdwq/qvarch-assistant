import type { McpTool } from '../mcp'
import { listingText } from '../../shared/agent/places'
import { findInPlace, listPlace, pathInRoots, readPlaceText } from '../agent/placeFiles'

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
      access: 'read',
      areas: ['core'],
      description: `Содержимое папки компьютера, открытой этому чату (${where}). path — путь в ней (относительный — от первой папки; пусто — сама папка). Папки помечены «/».`,
      inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'Путь папки; пусто — корень папки чата' } } },
      run: async (a) => {
        const dir = await pathInRoots(str(a.path) || roots[0], roots)
        const { entries, more } = await listPlace(dir)
        return listingText(dir, entries, more)
      },
    },
    {
      name: 'fs_read',
      access: 'read',
      areas: ['core'],
      description: 'Текстовый файл из папки чата, по частям: offset — с какого символа (ответ говорит, откуда читать дальше). Двоичные и очень большие файлы не читаются.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, offset: { type: 'number' } }, required: ['path'] },
      run: async (a) => readPlaceText(await pathInRoots(str(a.path), roots), typeof a.offset === 'number' ? a.offset : 0),
    },
    {
      name: 'fs_find',
      access: 'read',
      areas: ['core'],
      description: 'Поиск файлов и папок по имени в папке чата (и глубже): pattern — часть имени или шаблон (*.ts, README*). Ближние — первыми; .git и node_modules не просматриваются.',
      inputSchema: { type: 'object', properties: { pattern: { type: 'string' }, path: { type: 'string', description: 'Где искать; пусто — вся папка чата' } }, required: ['pattern'] },
      run: async (a) => {
        const root = await pathInRoots(str(a.path) || roots[0], roots)
        const { found, cut } = await findInPlace(root, str(a.pattern))
        if (!found.length) return `Ничего не найдено в ${root}`
        return [`${root}:`, ...found, ...(cut ? ['… (поиск остановлен: найдено или просмотрено слишком много — уточните шаблон или папку)'] : [])].join('\n')
      },
    },
  ]
}
