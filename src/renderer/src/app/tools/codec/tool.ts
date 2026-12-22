import { AGENT_DOES_IT, type BenchTool } from '../benchTool'

/** «Кодировки» in «Инструменты». */
export const tool: BenchTool = {
  order: 20,
  icon: 'binary',
  label: 'Кодировки',
  hint: 'JWT, UUID, Base64 (и изображения), хэши MD5 / SHA',
  ai: AGENT_DOES_IT,
}
