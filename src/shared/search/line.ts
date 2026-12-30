/** The search line's width in the window's header, px: narrow till it is pressed, then as wide as what is typed needs. */
export const LINE = {
  closed: 180,
  open: 440,
  max: 860,
  /** Its icon, paddings and the caret's room beside the text. */
  around: 60,
  /** An opened one is never narrower: the header's sections give it their room. */
  least: 280,
} as const

/** `text` — how wide its labels and words are. */
export const lineWidth = ({ open, text }: { open: boolean; text: number }): number => (open ? Math.min(LINE.max, Math.max(LINE.open, Math.ceil(text) + LINE.around)) : LINE.closed)
/** The header's free room is too little for an opened line. */
export const lineCrowded = (room: number): boolean => room < LINE.least
