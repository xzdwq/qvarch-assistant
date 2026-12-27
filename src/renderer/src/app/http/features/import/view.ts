import type { HttpFeatureView } from '../../httpFeatureViews'
import type { HttpCollection } from '../../useHttpCollection'

/** Postman files picked: brought in, what came over told. */
function pickPostman(c: HttpCollection): void {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', multiple: true })
  input.onchange = async () => {
    const files = [...(input.files ?? [])]
    if (files.length) alert(`Импорт из Postman\n\n${(await c.importPostman(files)).join('\n')}`)
  }
  input.click()
}

export const view: HttpFeatureView = {
  adds: (c) => [
    { label: 'Вставить: cURL или скопированный запрос', icon: 'clipboard', title: 'Из буфера обмена. cURL можно вставить и прямо в адрес запроса', run: c.paste },
    { label: 'Импорт из Postman…', icon: 'download', title: 'Коллекция (Collection v2.1 / v2.0) и окружение, .json — можно несколько файлов сразу', run: () => pickPostman(c) },
  ],
}
