import type { ActionSet } from '../../../../shared/actions/action'

/** «Инструменты»: what is done without opening one. */
export const actions: ActionSet = {
  order: 70,
  of: 'section:tools',
  actions: {
    count: {
      title: 'Калькулятор',
      line: '{expression}',
      words: ['посчитать', 'сколько будет', 'вычислить', 'процент', 'сумма', 'calculator', 'calc', 'count'],
      about: 'точный счёт: + − × ÷ ^, скобки, проценты (1000 + 15%, 15% от 2000), корень, sin, ln, log, округлить(2,345; 2)',
      icon: 'calculator',
      takes: { expression: { title: 'что посчитать', type: 'expression' } },
      risk: 'read',
      ai: true,
      verb: 'скопировать ответ',
      stays: true,
    },
  },
}
