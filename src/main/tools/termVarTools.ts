import type { TermVar } from '../../shared/terminal'
import { dropItems, editVars, varsRisky } from '../../shared/terminalListEdits'
import { insertGuide } from '../../shared/terminalInsertGuide'
import { isSecretName } from '../../shared/terminalPresets'
import { toolDoc } from '../../shared/agent/spec/toolDoc'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import { formulaProblem, insertsProblem } from '../terminal/presetVariables'
import { droppedText, idsSchema, itemsSchema, savedText } from './termListKit'
import type { ToolModule } from './toolModule'

/** The variables the presets' commands take. */
export const toolModule: ToolModule = {
  area: 'terminal', about: 'переменные для пресетов',
  tools: termVarTools,
}

/** (a password or a token by its name — never told) */
const varLine = (v: TermVar) => `- ${v.name} · id: ${v.id} · ${v.js ? 'формула' : 'текст'}: ${isSecretName(v.name) ? '(значение скрыто)' : v.value || '(пусто)'}`

export function termVarTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'term_vars',
      access: 'read',
      description: toolDoc({ does: 'Свои переменные пользователя для пресетов терминала и список встроенных', when: 'перед созданием или изменением переменных', returns: 'имя, id, текст или формула (по порядку), встроенные переменные и функции' }),
      inputSchema: { type: 'object', properties: {} },
      run: async () => `${c.termConfig().vars.map(varLine).join('\n') || 'Своих переменных нет'}\n\n${insertGuide()}`,
    },
    {
      name: 'term_var_save',
      access: 'write',
      risk: (a) => (varsRisky(a) ? 'risky' : 'write'),
      description: toolDoc({
        does: 'Создать или изменить переменные для пресетов терминала; формула и замена существующей — после подтверждения пользователя',
        when: 'одно значение нужно в нескольких пресетах',
        returns: 'что добавлено и изменено, с id',
        rules: ['term.lists'],
      }),
      inputSchema: itemsSchema({
        name: { type: 'string', description: 'Латинские буквы, цифры, _ и $, не с цифры; имя встроенной переменной её заменит' },
        value: { type: 'string', description: 'Текст (в нём можно {{ … }}) или, при js: true, выражение JavaScript' },
        js: { type: 'boolean', description: 'true — value это формула; по умолчанию false' },
        before: { type: 'string', description: 'id переменной, перед которой поставить: формула видит только те, что выше; без него новая — в конец' },
      }),
      run: async (a) => {
        const e = editVars(c.termConfig().vars, a.items)
        // (one broken variable stops every preset: not kept at all)
        for (const v of [...e.added, ...e.changed]) {
          const bad = v.js ? formulaProblem(v.value) : insertsProblem(v.value)
          if (bad) throw new Error(`Ничего не сохранено. «${v.name}»: ${bad}`)
        }
        c.setTermConfig({ vars: e.list })
        return savedText(e)
      },
    },
    {
      name: 'term_var_delete',
      access: 'write',
      risk: 'risky',
      description: toolDoc({ does: 'Удалить свои переменные терминала — после подтверждения пользователя', returns: 'что удалено и какие пресеты и переменные их ещё упоминают' }),
      inputSchema: idsSchema,
      run: async (a) => {
        const { presets, vars } = c.termConfig()
        const { list, dropped } = dropItems(vars, a.ids)
        const names = new Set(dropped.map((v) => v.name))
        const speaks = (text: string) => (text.match(/[\w$]+/g) ?? []).some((w) => names.has(w))
        const left = [...presets.filter((p) => [...p.cmd.matchAll(/\{\{([\s\S]+?)\}\}/g)].some((m) => speaks(m[1]))), ...list.filter((v) => (v.js || v.value.includes('{{')) && speaks(v.value))]
        c.setTermConfig({ vars: list })
        return `${droppedText(dropped)}${left.length ? `\nИх ещё упоминают: ${left.map((x) => `«${x.name}»`).join(', ')}` : ''}`
      },
    },
  ]
}
