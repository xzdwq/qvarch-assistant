import type { ActionSet } from '../../../../shared/actions/action'

/** The terminal. */
export const actions: ActionSet = {
  order: 50,
  of: 'section:terminal',
  actions: {
    newShell: {
      title: 'Новый терминал',
      words: ['создать', 'открыть терминал', 'консоль', 'командная строка', 'shell', 'powershell', 'new terminal', 'create'],
      about: 'новая вкладка терминала',
      icon: 'terminal',
      risk: 'write',
      ai: { none: 'ИИ открывает терминал вместе с командой — term_run' },
    },
    dock: {
      title: 'Терминал снизу: показать или скрыть',
      words: ['терминал снизу', 'панель терминала', 'terminal panel'],
      about: 'терминал под любым разделом (Ctrl+`)',
      icon: 'terminal',
      risk: 'write',
      ai: { none: 'что стоит на экране под разделом, решает человек' },
    },
  },
}
