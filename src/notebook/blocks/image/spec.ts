import { IMAGE_EMBED } from '../../../shared/vault'
import type { BlockSpec } from '../../domain/blockSpec'
import { fixedHeight, singleLine } from '../detectors'

/** A picture embedded on a line of its own (![[.images/….png]]); «@изображение» picks a file. */
export const spec: BlockSpec<'image'> = {
  kind: 'image',
  ai: {
    guide: 'Картинка заметки — отдельная строка ![[.images/<файл>]]. Файл кладёт в хранилище media_add (по ссылке http(s), data: или снимок страницы page_shot); картинка, что уже есть в другой заметке, — та же строка.',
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
      keys: ['изображение', 'картинка', 'фото', 'image', 'picture', 'img', 'photo'],
      run: () => ({ kind: 'request', action: 'pickImage' }),
      preset: false,
    },
  ],
}
