import type { AppArea } from '../appArea'

export const area: AppArea = {
  order: 40,
  title: 'Блокнот',
  icon: 'note',
  about: 'создавать, дополнять и читать любые заметки, переносить в них страницы сайтов',
  methods: {
    create: `await ext.app.notes.create({ folder, name, text, props })  // путь новой заметки; имя занято — берётся свободное
// props — свойства заметки, например { source: url }: по ним её потом находит find`,
    append: `await ext.app.notes.append(path, text) // дописать в конец`,
    read: `await ext.app.notes.read(path)         // Markdown; скрытые значения замаскированы`,
    find: `await ext.app.notes.find({ prop, value })  // пути заметок с таким свойством`,
    fromHtml: `await ext.app.notes.fromHtml({ html, baseUrl, images })  // HTML части страницы → Markdown для create / append
// ссылки полные, картинки сохранены в блокнот под входом пользователя на сайте (images: false — не сохранять)`,
  },
}
