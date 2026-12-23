import { describe, expect, it } from 'vitest'
import { BOARD_H, boardDocOf, boardHeightOf, boardMd, boardModeOf, boardPathOf, withBoardDoc, withBoardHeight, withBoardMode } from '../../src/notebook/blocks/board/model'
import { BLOCK_H } from '../../src/notebook/domain/blockInfo'

describe('a board in a note', () => {
  it('only shown by default (as before) — drawn on when it says so', () => {
    expect(boardModeOf(boardMd('Доски/План.qboard'))).toBe('view')
    expect(boardModeOf(boardMd('Доски/План.qboard', 'edit'))).toBe('edit')
    expect(boardPathOf(boardMd('Доски/План.qboard', 'edit'))).toBe('Доски/План.qboard')
    // an old block (no mode line) and a mode not known — only shown
    expect(boardModeOf('```board\npath: a.qboard\nmode: draw\n```')).toBe('view')
  })
  it('its height: the default, as kept (within a block’s bounds); its mode and document changed — the height stays', () => {
    const md = boardMd('Доски/План.qboard', 'edit')
    expect(boardHeightOf(md)).toBe(BOARD_H)
    const tall = withBoardHeight(md, 720)
    expect(tall).toBe('```board\npath: Доски/План.qboard\nmode: edit\nheight: 720\n```')
    expect(boardHeightOf(tall)).toBe(720)
    expect(boardHeightOf(withBoardHeight(md, 5))).toBe(BLOCK_H.min)
    expect(boardHeightOf('```board\npath: a.qboard\nheight: много\n```')).toBe(BOARD_H)
    const viewed = withBoardMode(tall, 'view')
    expect([boardModeOf(viewed), boardHeightOf(viewed)]).toEqual(['view', 720])
    expect(boardModeOf(withBoardMode(viewed, 'edit'))).toBe('edit')
    const doc = '0f8fad5b-d9cb-469f-a165-70867728950e'
    const shared = withBoardDoc(tall, doc)
    expect([boardDocOf(shared), boardHeightOf(shared), boardPathOf(shared)]).toEqual([doc, 720, 'Доски/План.qboard'])
  })
})
