import type { BlockSpec } from '../../domain/blockSpec'
import { fenceOfLang, fixedHeight } from '../detectors'
import { mermaidMd, NEW_MERMAID } from './model'

/** A diagram (```mermaid): flowchart, sequence, states, ER, Gantt. */
export const spec: BlockSpec<'mermaid'> = {
  kind: 'mermaid',
  safe: true,
  title: 'Схема',
  detect: fenceOfLang('mermaid'),
  estimateHeight: fixedHeight(300),
  rawEditable: true,
  ai: { guide:'Схема на языке Mermaid (flowchart, sequenceDiagram, gantt, classDiagram…): процессы, связи, сроки.' },
  commands: [
    {
      id: 'mermaid',
      order: 260,
      group: 'text',
      title: 'Схема',
      hint: 'Блок-схема, последовательность, состояния, ER, Gantt (Mermaid)',
      icon: 'branch',
      words: ['схема', 'mermaid', 'flowchart', 'диаграмма', 'diagram', 'sequence', 'блок-схема'],
      run: () => ({ kind: 'insertBlock', markdown: mermaidMd(NEW_MERMAID) }),
    },
  ],
}
