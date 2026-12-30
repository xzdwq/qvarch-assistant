import type { TermPreset } from '../../shared/terminal'
import { dropItems, editPresets, presetsRisky } from '../../shared/terminalListEdits'
import { insertGuide } from '../../shared/terminalInsertGuide'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { insertsProblem } from '../terminal/presetVariables'
import { droppedText, idsSchema, itemsSchema, savedText } from './termListKit'
import type { ToolModule } from './toolModule'

/** The terminal's presets: the person's buttons with commands, made and changed for them. */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'пресеты — кнопки с командами терминала',
  tools: termPresetTools,
  rules: [{ id: 'term.lists', text: 'Пресеты, переменные и реакции терминала меняй их инструментами, не файлом настроек: открытое приложение его перезапишет.' }],
}

const presetLine = (p: TermPreset) =>
  `- ${p.group ? `[${p.group}] ` : ''}${p.name} · id: ${p.id} · ${p.run ? 'выполняется сразу' : 'только вписывается'}\n  ${p.cmd}${p.script ? `\n  скрипт:\n${p.script}` : ''}`

export function termPresetTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'term_presets',
      access: 'read',
      description: toolDoc({ does: 'Пресеты терминала — кнопки пользователя с командами в один клик', when: 'перед созданием или изменением пресетов', returns: 'группа, имя, id, команда и как писать подстановки' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => `${c.termConfig().presets.map(presetLine).join('\n') || 'Пресетов нет'}\n\n${insertGuide()}`,
    },
    {
      name: 'term_preset_save',
      access: 'write',
      risk: (a) => (presetsRisky(a) ? 'risky' : 'write'),
      description: toolDoc({
        does: 'Создать или изменить пресеты команд терминала (один или сразу много), сгруппировать их',
        when: 'пользователь просит добавить команды или кнопки в терминал',
        not: 'запуска команды сейчас — term_run',
        returns: 'что добавлено и изменено, с id',
        rules: ['term.lists'],
      }),
      inputSchema: itemsSchema({
        name: { type: 'string', description: 'Надпись на кнопке; нет — начало команды' },
        cmd: { type: 'string', description: 'Команда PowerShell (на SSH-вкладке — оболочки сервера); подстановки — как в ответе term_presets' },
        run: { type: 'boolean', description: 'true (по умолчанию) — выполнить по клику, false — только вписать в строку' },
        script: { type: 'string', description: 'Длинный скрипт PowerShell внутри пресета; cmd тогда можно не задавать' },
        group: { type: 'string', description: 'Группа в списке (новая создастся сама); пустая строка — вне групп' },
      }),
      run: async (a) => {
        const e = editPresets(c.termConfig().presets, a.items)
        for (const p of [...e.added, ...e.changed]) {
          const bad = insertsProblem(p.cmd)
          if (bad) throw new Error(`Ничего не сохранено. «${p.name}»: ${bad}`)
        }
        c.setTermConfig({ presets: e.list })
        return savedText(e)
      },
    },
    {
      name: 'term_preset_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить пресеты терминала — после подтверждения пользователя' }),
      inputSchema: idsSchema,
      run: async (a) => {
        const { list, dropped } = dropItems(c.termConfig().presets, a.ids)
        c.setTermConfig({ presets: list })
        return droppedText(dropped)
      },
    },
  ]
}
