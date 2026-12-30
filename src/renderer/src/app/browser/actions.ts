import type { ActionSet } from '../../../../shared/actions/action'

/** The built-in browser. */
export const actions: ActionSet = {
  order: 40,
  of: 'section:browser',
  actions: {
    open: {
      title: 'Открыть адрес в браузере',
      line: 'Открыть {url}',
      words: ['открыть', 'браузер', 'сайт', 'страница', 'адрес', 'url', 'open', 'перейти'],
      about: 'страница в новой вкладке встроенного браузера',
      icon: 'globe',
      takes: { url: { title: 'адрес', type: 'url' } },
      gives: 'tab',
      risk: 'write',
      ai: true,
      bridge: true,
    },
    showTab: {
      title: 'Показать вкладку браузера',
      line: 'Показать вкладку',
      words: ['вкладка', 'открытая вкладка', 'tab', 'switch tab'],
      about: 'одна из открытых вкладок встроенного браузера',
      icon: 'globe',
      takes: { tab: { title: 'вкладка', type: 'tab' } },
      gives: 'tab',
      risk: 'write',
      ai: true,
    },
  },
}
