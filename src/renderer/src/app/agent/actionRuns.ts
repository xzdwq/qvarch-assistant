import type { ActionRun } from '@shared/actions/action'
import { chatUrl } from '@shared/notebook/links'
import { chatTitleOf } from '@shared/transport/chat'
import { newChat } from '../../lib/chatActions'
import { openUrl } from '../../lib/links'

export const runs: Record<string, ActionRun> = {
  async newChat({ title }) {
    const name = title ? String(title) : chatTitleOf('', new Date())
    const { id } = await newChat(name)
    openUrl(chatUrl(id))
    return { said: `Создан чат «${name}»` }
  },
}
