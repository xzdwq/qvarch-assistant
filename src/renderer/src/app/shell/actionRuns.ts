import type { ActionRun } from '@shared/actions/action'
import type { AppCommand } from '@shared/api'
import { askAppDialog, type AppDialog } from '../../lib/screenAsk'
import { useAppReload } from './useAppReload'

/** A command of the app itself, and what is said of it. */
const command =
  (cmd: AppCommand, said: string): ActionRun =>
  () => {
    window.qa.command(cmd)
    return { said }
  }
/** A dialog of the header's menu. */
const dialog =
  (which: AppDialog, said: string): ActionRun =>
  () => {
    askAppDialog.ask(which)
    return { said }
  }
const { reload } = useAppReload()

export const runs: Record<string, ActionRun> = {
  async reload() {
    await reload()
    return { said: 'Окно обновляется' }
  },
  island: command('island-toggle', 'Готово: island показан или скрыт'),
  islandHome: command('island-reset', 'Island наверху по центру'),
  dataFolder: command('open-data-folder', 'Открыта папка с данными'),
  devtools: command('devtools', 'Готово: инструменты разработчика показаны или скрыты'),
  guide: dialog('guide', 'Открыта инструкция'),
  info: dialog('info', 'Открыты свойства приложения'),
  quit: command('quit', 'Приложение закрывается'),
}
