import { isEmoji } from '../../emoji'
import type { ValueType } from '../value'

export const value: ValueType = {
  title: 'эмодзи',
  example: '😀',
  spotted: true,
  read: (t) => (isEmoji(t.trim()) ? t.trim() : undefined),
}
