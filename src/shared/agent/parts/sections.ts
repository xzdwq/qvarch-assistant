import { sectionBrief } from '../spec/areas'
import type { ContextPart } from '../spec/part'
import { WITH_TOOLS } from '../spec/rules'
import { listLines, tag } from '../spec/text'

/** The app's sections, as their modules say, and what the agent does in each (the app's chat). */
export const part: ContextPart = {
  tag: 'sections',
  side: 'system',
  order: 30,
  rules: [
    {
      id: 'app.work',
      when: { surface: 'app', access: WITH_TOOLS },
      text: 'Поручение выполняй сам: переходи в раздел, где работа (app_open), и действуй его инструментами; не проси пользователя открыть, нажать или показать. В ответе — итог и ссылки на сделанное.',
    },
  ],
  say: ({ p, s }) => {
    const sections = p.areaData?.sections ?? []
    return s.surface === 'app' ? tag('sections', listLines(sections.map((x) => `${x.label} (${x.id}): ${sectionBrief(x, p.areaData?.areas)}`))) : ''
  },
}
