import type { ActionSet } from '../../../../../../shared/actions/action'

/** The check of the pages turned on and off. */
export const actions: ActionSet = {
  order: 41,
  of: 'panel:check',
  actions: {
    watch: {
      title: 'Следить за ошибками страницы',
      words: ['проверка', 'проверить', 'проверять', 'ошибки', 'check', 'watch', 'errors'],
      about: 'панель «Проверка» открыта и следит за вкладками',
      icon: 'bug',
      takes: { tab: { title: 'вкладка', type: 'tab', optional: true } },
      gives: 'tab',
      risk: 'write',
      ai: true,
    },
    stop: {
      title: 'Не следить за ошибками страниц',
      words: ['выключить проверку', 'остановить проверку', 'stop check'],
      about: 'слежение «Проверки» выключено, найденное остаётся',
      icon: 'bug',
      risk: 'write',
      ai: true,
    },
  },
}
