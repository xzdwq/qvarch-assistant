import { addExample, compareAnswers, diffText, exampleOf } from '@shared/httpExamples'
import { withHttpDoc } from '../../../../lib/httpImport'
import { httpRequestOf, textOf } from '../../agentArgs'
import type { AgentArgs } from '../../httpFeature'
import type { HttpFeatureOps } from '../../httpFeatureOps'
import { answerOf, LAST, lastAnswer, previousAnswer } from './answers'

const requestOf = (a: AgentArgs) => withHttpDoc((d) => httpRequestOf(d, textOf(a.ref, 'ref')), false)

export const ops: HttpFeatureOps = {
  tools: {
    async http_example_save(a) {
      const { id } = await requestOf(a)
      const answer = await lastAnswer({ id })
      if (!answer) throw new Error('У запроса ещё нет ответа — сначала http_run')
      const example = exampleOf(answer, textOf(a.name, 'name — имя примера'))
      return withHttpDoc((d) => {
        const r = httpRequestOf(d, id)
        addExample(r, example)
        return `Примеры «${r.name}»: ${r.examples!.map((e) => `«${e.name}» (${e.status})`).join(', ')}`
      }, true)
    },
    async http_compare(a) {
      const req = await requestOf(a)
      const left = typeof a.left === 'string' && a.left ? a.left : await previousAnswer(req)
      if (!left) throw new Error('Сравнивать не с чем: прошлого ответа нет. Задай left — имя примера или запуск из http_history')
      const [l, r] = await Promise.all([answerOf(req, left), answerOf(req, typeof a.right === 'string' && a.right ? a.right : LAST)])
      return diffText(compareAnswers(l, r))
    },
  },
}
