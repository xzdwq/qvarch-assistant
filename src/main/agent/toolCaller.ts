import { clipAnswer } from '../../shared/agent/clip'
import type { McpTool } from '../mcp'

/** The loop's tool call: the tool by its name (an unknown one — said to the model), its answer within the model's share. */
export const callerOf = (tools: readonly McpTool[]) => async (c: { name: string; input: Record<string, unknown> }): Promise<string> => {
  const t = tools.find((x) => x.name === c.name)
  if (!t) throw new Error(`Нет инструмента ${c.name}`)
  return clipAnswer(await t.run(c.input), t.inputSchema)
}
