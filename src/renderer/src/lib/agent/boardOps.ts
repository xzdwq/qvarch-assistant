import { isDarkPaper, serializeBoard } from '@shared/whiteboard'
import { freshBoard } from '../boardPrefs'
import { measureText } from '../../components/board/textMeasure'
import { inkColors } from '../../components/board/toolPrefs'

/**
 * An agent's boards in the window, what only the window knows: a new board made as one's own are (the background
 * picked last), the texts measured in the board's font, the ink that shows on a paper.
 */
export const boardOps = {
  /** A new board in the folder — its path. */
  boardNew: (a: Record<string, unknown>) => window.qa.vaultCreate(String(a.dir ?? ''), 'board', String(a.name), serializeBoard(freshBoard())),
  /** The boxes of the texts (as asked, one each) and the ink of the paper (its colour). */
  async boardLook(a: Record<string, unknown>) {
    const texts = Array.isArray(a.texts) ? (a.texts as Array<{ text: string; size: number }>) : []
    return { boxes: texts.map((t) => measureText(String(t.text), Number(t.size))), ink: inkColors(isDarkPaper(String(a.paper ?? '')))[0] }
  },
}
