import type { McpTool } from '../mcp'
import type { ToolModule } from './toolModule'
import type { ToolCtx } from '../mcpTools'
import { opt } from './toolArgs'
import { toolDoc } from '../../shared/agent/spec/toolDoc'

/** The notes' pictures and recordings, put into the vault by the agent. */
export const toolModule: ToolModule = { area: 'notebook', about: 'изображения и аудио в заметках', tools: mediaTools }

export function mediaTools(c: ToolCtx): McpTool[] {
  return [
    {
      name: 'media_add',
      access: 'write',
      description: toolDoc({
        does: 'Положить картинку (PNG, JPEG, GIF, WebP, BMP) или запись голоса (WebM) в хранилище блокнота — по ссылке или из снимка страницы page_shot',
        returns: 'строка ![[…]] для заметки (отдельной строкой: note_edit) и путь .images/… для board_draw',
      }),
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Ссылка http(s) или адрес data:' },
          shot: { type: 'string', description: 'Путь снимка из ответа page_shot' },
        },
      },
      run: async (a) => {
        const url = opt(a.url)
        const shot = opt(a.shot)
        if (!url === !shot) throw new Error('Нужно одно из двух: url или shot')
        const rel = url ? await c.media.fromUrl(url) : await c.media.fromShot(shot!)
        return `Сохранено: ${rel}\nВ заметку — отдельной строкой: ![[${rel}]]`
      },
    },
  ]
}
