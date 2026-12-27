import { ONLY_BY_HAND } from '../../shared/httpGuard'
import type { ToolRisk } from '../../shared/agent/toolPolicy'
import { httpAgentTools } from '../../renderer/src/app/http/agentTools'
import type { McpTool } from '../mcp'
import type { ToolCtx } from '../mcpTools'
import type { ToolModule } from './toolModule'

/** The HTTP section: its tools are its features' (`app/http/features/<id>/spec.ts`), a feature's full guide comes with its tool. */
export const toolModule: ToolModule = {
  area: 'http',
  about: 'HTTP-запросы: коллекция, переменные и окружения, запуск, прогон папок, сравнение ответов',
  tools: httpTools,
  rules: [
    { id: 'http.save', text: 'Запрос, нужный пользователю, — в раздел HTTP (http_save, общие значения — {{переменные}}), проверка — http_run.' },
    { id: 'http.guide', text: 'Как заполнять поля запроса и папки (авторизация, тело, скрипты, проверки, отправка, прогон) — http_guide с нужной возможностью: читай перед тем, как впервые её использовать.' },
    { id: 'http.protected', text: `В защищённом окружении изменяющий запрос не уйдёт. ${ONLY_BY_HAND}. Так и скажи пользователю, другим способом не отправляй.` },
  ],
}

/** The window does the work: the open section keeps the collection, and shows what the agent does there. */
export function httpTools(c: ToolCtx): McpTool[] {
  return httpAgentTools().map(({ risk, ...t }) => ({
    ...t,
    // (what cannot be told — the riskiest)
    ...(risk === 'asks' ? { risk: (args: Record<string, unknown>) => c.ui<ToolRisk>('httpRisk', { tool: t.name, args }).catch((): ToolRisk => 'risky') } : risk ? { risk } : {}),
    run: (args) => c.ui<string>('httpTool', { tool: t.name, args }),
  }))
}
