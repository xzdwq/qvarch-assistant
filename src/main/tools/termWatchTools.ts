import type { TermWatch } from '../../shared/terminal'
import { watchPatternsShort } from '../../shared/terminalEdit'
import { dropItems, editWatches } from '../../shared/terminalListEdits'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { droppedText, idsSchema, itemsSchema, savedText } from './termListKit'
import type { ToolModule } from './toolModule'

/** The reactions to words in the terminals' output: a notice and a blinking light for the person. */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'реакции на слова в выводе терминала',
  tools: termWatchTools,
}

const watchLine = (w: TermWatch) =>
  `- ${w.name} · id: ${w.id} · ${w.on ? 'включена' : 'выключена'} · ${watchPatternsShort(w)}${w.ignoreCase ? ' · без учёта регистра' : ''}${w.word ? ' · слово целиком' : ''}`

export function termWatchTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'term_watches',
      access: 'read',
      description: toolDoc({ does: 'Реакции терминала: за какими словами в выводе команд следит приложение', returns: 'имя, id, включена ли, слова и регулярки' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => c.termConfig().watches.map(watchLine).join('\n') || 'Реакций нет',
    },
    {
      name: 'term_watch_save',
      access: 'write',
      description: toolDoc({
        does: 'Создать, изменить, включить или выключить реакции на слова в выводе терминала (уведомление и мигающий индикатор)',
        when: 'пользователь хочет узнавать, что в выводе появилось слово или ошибка',
        returns: 'что добавлено и изменено, с id',
        rules: ['term.lists'],
      }),
      inputSchema: itemsSchema({
        name: { type: 'string', description: 'Название в уведомлении; нет — первое слово' },
        patterns: { type: 'string', description: 'По одному в строке: текст или /регулярка/флаги' },
        ignoreCase: { type: 'boolean', description: 'Без учёта регистра, по умолчанию true' },
        word: { type: 'boolean', description: 'Только слово целиком, по умолчанию false' },
        color: { type: 'string', description: 'Цвет #rrggbb; нет — следующий из палитры' },
        on: { type: 'boolean', description: 'Включена, по умолчанию true' },
      }),
      run: async (a) => {
        const e = editWatches(c.termConfig().watches, a.items)
        c.setTermConfig({ watches: e.list })
        return savedText(e)
      },
    },
    {
      name: 'term_watch_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить реакции терминала — после подтверждения пользователя', not: 'временного отключения — term_watch_save с on: false' }),
      inputSchema: idsSchema,
      run: async (a) => {
        const { list, dropped } = dropItems(c.termConfig().watches, a.ids)
        c.setTermConfig({ watches: list })
        return droppedText(dropped)
      },
    },
  ]
}
