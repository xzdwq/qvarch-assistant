/**
 * A chat's icon is the emoji its title starts with (set by the person from the emoji list, or by the AI naming the
 * chat): the title stays one string everywhere (the server, links, search), the lists show the emoji as a tile.
 */

/** One emoji at the start: a flag, a keycap, or a pictograph with its variation / skin tone / ZWJ joins. */
const LEADING_EMOJI =
  /^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)\s*/u

/** A title's emoji (none — '') and the words after it. */
export function titleEmoji(title: string): { emoji: string; text: string } {
  const t = title.trim()
  const m = LEADING_EMOJI.exec(t)
  if (!m) return { emoji: '', text: t }
  const text = t.slice(m[0].length).trim()
  // (a title that is an emoji only stays a title)
  return text ? { emoji: m[0].trim(), text } : { emoji: '', text: t }
}

/** The title with this emoji at its start ('' — none): the old one replaced. */
export function withTitleEmoji(title: string, emoji: string): string {
  const { text } = titleEmoji(title)
  return emoji ? `${emoji} ${text}` : text
}
