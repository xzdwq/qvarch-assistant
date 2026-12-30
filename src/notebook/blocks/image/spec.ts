import { IMAGE_EMBED } from '../../../shared/vault'
import type { BlockSpec } from '../../domain/blockSpec'
import { fixedHeight, singleLine } from '../detectors'

/** A picture embedded on a line of its own (![[.images/….png]], at a width — ![[.images/….png|300]]); «@изображение» picks a file. */
export const spec: BlockSpec<'image'> = {
  kind: 'image',
  safe: true,
  ai: {
    guide: 'Картинка заметки — отдельная строка ![[.images/<файл>]]. Ширина показа в пикселях — после черты: ![[.images/<файл>|300]] (без числа — её собственная, не шире заметки; пропорции сохраняются, файл не меняется); правя заметку, ширину не теряй. Файл кладёт в хранилище media_add (по ссылке http(s), data: или снимок страницы page_shot); картинка, что уже есть в другой заметке, — та же строка.',
  },
  title: 'Изображение',
  detect: singleLine(41, IMAGE_EMBED),
  estimateHeight: fixedHeight(320),
  rawEditable: false,
  // (a picture with no head to fold to)
  fold: 'none',
  commands: [
    {
      id: 'image',
      order: 300,
      group: 'media',
      title: 'Изображение',
      hint: 'Вставить картинку из файла',
      icon: 'image',
      words: ['изображение', 'картинка', 'фото', 'image', 'picture', 'img', 'photo'],
      run: () => ({ kind: 'request', action: 'pickImage' }),
      preset: false,
    },
  ],
}
