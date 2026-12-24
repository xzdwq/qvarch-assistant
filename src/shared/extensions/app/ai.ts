import type { AppArea } from '../appArea'

export const area: AppArea = {
  order: 50,
  title: 'Вызов ИИ',
  icon: 'sparkles',
  about: 'задать модели вопрос о тексте; текст уходит поставщику модели',
  methods: {
    ask: `await ext.app.ai.ask({ prompt, text, profile })  // ответ модели текстом, без инструментов; только если пользователь просил ИИ
// profile — название профиля ИИ (профиль один — не нужен)`,
  },
}
