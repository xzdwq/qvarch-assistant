import { describe, expect, it } from 'vitest'
import { cellBox, isClipped, normalizeRange } from '../../src/shared/pdfConvert/cellRanges'
import { changesSheet, cleanConvertOptions, DEFAULT_CONVERT_OPTIONS, familyOf, pdfNameOf, type ConvertOptions } from '../../src/shared/pdfConvert/constants'
import { inspectWorkbook, patchSheet, printAreasOf, printSetupParts, sheetRef, WORKBOOK, WORKBOOK_RELS, workbookSheets } from '../../src/shared/pdfConvert/xlsxPrint'
import { decodeText, textPageHtml } from '../../src/shared/pdfConvert/textPage'

const opts = (o: Partial<ConvertOptions>): ConvertOptions => ({ ...DEFAULT_CONVERT_OPTIONS, ...o })

const RELS = `<?xml version="1.0"?><Relationships xmlns="r"><Relationship Id="rId1" Type="ws" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Type="ws" Id="rId2"/></Relationships>`
const BOOK = (names = '') =>
  `<workbook xmlns="m" xmlns:r="r"><sheets><sheet name="Итог" sheetId="1" r:id="rId1"/><sheet r:id="rId2" name="A &amp; B" sheetId="2"/></sheets>${names}<calcPr/></workbook>`
const SHEET = (body = '') => `<worksheet xmlns="m"><dimension ref="A1:K50"/><sheetData/><pageMargins left="0.7"/>${body}<drawing r:id="rId9"/></worksheet>`

function pkg(parts: Record<string, string>) {
  return (path: string) => parts[path]
}

describe('cell ranges', () => {
  it('reads and normalises ranges', () => {
    expect(cellBox('b2:a1')).toEqual({ c1: 1, r1: 1, c2: 2, r2: 2 })
    expect(cellBox('$C$5')).toEqual({ c1: 3, r1: 5, c2: 3, r2: 5 })
    expect(normalizeRange('a1:j40')).toBe('$A$1:$J$40')
    expect(() => cellBox('A1:B2:C3')).toThrow(/A1:J40/)
    expect(() => normalizeRange('лист')).toThrow(/A1:J40/)
  })
  it('tells a print area that leaves filled cells out', () => {
    expect(isClipped('A1:J40', 'A1:K50')).toBe(true)
    expect(isClipped('A1:K50', 'B2:K50')).toBe(false)
    expect(isClipped('A1:E50,F1:K50', 'A1:K50')).toBe(false)
    expect(isClipped('мусор', 'A1:B2')).toBe(false)
  })
})

describe('formats and options', () => {
  it('knows the families', () => {
    expect(familyOf('Отчёт.XLSX')).toBe('sheet')
    expect(familyOf('a.b.docx')).toBe('word')
    expect(familyOf('scan.jpeg')).toBe('image')
    expect(familyOf('file.pdf')).toBe('pdf')
    expect(familyOf('archive.zip')).toBeUndefined()
    expect(familyOf('noext')).toBeUndefined()
    expect(pdfNameOf('Отчёт.v2.xlsx')).toBe('Отчёт.v2.pdf')
  })
  it('cleans what came over IPC', () => {
    expect(cleanConvertOptions({ fitToWidth: true, orientation: 'sideways', printAreas: { L: ' A1:B2 ', E: '  ', N: 5 }, x: 1 })).toEqual(opts({ fitToWidth: true, printAreas: { L: 'A1:B2' } }))
    expect(cleanConvertOptions(null)).toEqual(DEFAULT_CONVERT_OPTIONS)
    expect(changesSheet(DEFAULT_CONVERT_OPTIONS)).toBe(false)
    expect(changesSheet(opts({ orientation: 'landscape' }))).toBe(true)
  })
})

describe('xlsx print setup', () => {
  it('lists the sheets with their parts, either attribute order and absolute targets', () => {
    expect(workbookSheets(BOOK(), RELS)).toEqual([
      { name: 'Итог', path: 'xl/worksheets/sheet1.xml' },
      { name: 'A & B', path: 'xl/worksheets/sheet2.xml' },
    ])
  })
  it('reads print areas: quoted names, several ranges, commas inside a name', () => {
    const names = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Итог!$A$1:$J$40</definedName><definedName name="_xlnm.Print_Area" localSheetId="1">'A, &amp; B'!$A$1:$B$9,'A, &amp; B'!$D$1:$E$9</definedName><definedName name="other">x</definedName></definedNames>`
    expect([...printAreasOf(BOOK(names))]).toEqual([
      [0, 'A1:J40'],
      [1, 'A1:B9,D1:E9'],
    ])
  })
  it('inspects: clipped when the area misses filled cells', () => {
    const names = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Итог!$A$1:$J$40</definedName></definedNames>`
    const read = pkg({ [WORKBOOK]: BOOK(names), [WORKBOOK_RELS]: RELS, 'xl/worksheets/sheet1.xml': SHEET(), 'xl/worksheets/sheet2.xml': '<worksheet><dimension ref="A1"/></worksheet>' })
    expect(inspectWorkbook(read)).toEqual([
      { name: 'Итог', printArea: 'A1:J40', usedRange: 'A1:K50', clipped: true },
      { name: 'A & B', printArea: undefined, usedRange: 'A1', clipped: false },
    ])
  })
  it('changes nothing when nothing is chosen', () => {
    expect(printSetupParts(pkg({}), DEFAULT_CONVERT_OPTIONS)).toEqual({})
  })
  it('drops every print area when they are ignored (and the emptied list)', () => {
    const names = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Итог!$A$1:$J$40</definedName></definedNames>`
    const parts = printSetupParts(pkg({ [WORKBOOK]: BOOK(names), [WORKBOOK_RELS]: RELS }), opts({ ignorePrintArea: true }))
    expect(parts[WORKBOOK]).toBe(BOOK())
  })
  it('replaces one sheet’s area, keeps the other’s, adds the list where it belongs', () => {
    const names = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Итог!$A$1:$J$40</definedName><definedName name="_xlnm.Print_Area" localSheetId="1">'A &amp; B'!$A$1:$B$2</definedName></definedNames>`
    const book = printSetupParts(pkg({ [WORKBOOK]: BOOK(names), [WORKBOOK_RELS]: RELS }), opts({ printAreas: { Итог: 'a1:k50,m1:n2' } }))[WORKBOOK]
    expect(book).toContain(`<definedName name="_xlnm.Print_Area" localSheetId="0">'Итог'!$A$1:$K$50,'Итог'!$M$1:$N$2</definedName>`)
    expect(book).toContain(`'A &amp; B'!$A$1:$B$2`)
    expect(book).not.toContain('$J$40')
    const fresh = printSetupParts(pkg({ [WORKBOOK]: BOOK(), [WORKBOOK_RELS]: RELS }), opts({ printAreas: { 'A & B': 'A1:C3' } }))[WORKBOOK]
    expect(fresh).toContain(`</sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="1">'A &amp; B'!$A$1:$C$3</definedName></definedNames><calcPr/>`)
  })
  it('refuses an unknown sheet and a bad range', () => {
    const read = pkg({ [WORKBOOK]: BOOK(), [WORKBOOK_RELS]: RELS })
    expect(() => printSetupParts(read, opts({ printAreas: { Нет: 'A1:B2' } }))).toThrow(/нет листов: Нет/)
    expect(() => printSetupParts(read, opts({ printAreas: { Итог: 'A1-B2' } }))).toThrow(/A1:J40/)
  })
  it('fits a sheet to the width: A4, fitToPage, the page setup after the margins', () => {
    const xml = patchSheet(SHEET(), opts({ fitToWidth: true, orientation: 'landscape' }))
    expect(xml).toContain('<worksheet xmlns="m"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
    expect(xml).toContain('<pageMargins left="0.7"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/><drawing')
  })
  it('puts a sheet on one page, editing the tags that are there (with a prefix too)', () => {
    const xml = patchSheet('<x:worksheet xmlns:x="m"><x:sheetPr><x:tabColor rgb="1"/></x:sheetPr><x:pageSetup scale="50" orientation="portrait"/></x:worksheet>', opts({ singlePageSheets: true }))
    expect(xml).toBe('<x:worksheet xmlns:x="m"><x:sheetPr><x:tabColor rgb="1"/><x:pageSetUpPr fitToPage="1"/></x:sheetPr><x:pageSetup scale="50" orientation="portrait" fitToWidth="1" fitToHeight="1"/></x:worksheet>')
  })
  it('places a new page setup before what follows it when there are no margins', () => {
    expect(patchSheet('<worksheet><sheetData/><headerFooter/></worksheet>', opts({ orientation: 'portrait' }))).toBe('<worksheet><sheetData/><pageSetup orientation="portrait"/><headerFooter/></worksheet>')
    expect(patchSheet('<worksheet><sheetData/></worksheet>', opts({ orientation: 'portrait' }))).toBe('<worksheet><sheetData/><pageSetup orientation="portrait"/></worksheet>')
  })
  it('quotes sheet names in formulas', () => {
    expect(sheetRef('Sheet1')).toBe('Sheet1')
    expect(sheetRef("Отчёт за 'май'")).toBe("'Отчёт за ''май'''")
  })
})

describe('text files', () => {
  it('reads the encodings', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0xd0, 0xaf]))).toBe('Я')
    expect(decodeText(new Uint8Array([0xd0, 0xaf]))).toBe('Я')
    expect(decodeText(new Uint8Array([0xdf, 0xe0]))).toBe('Яа')
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x2f, 0x04]))).toBe('Я')
  })
  it('escapes the text into the page', () => {
    expect(textPageHtml('<b>&\r\n', 'x')).toContain('<pre>&lt;b&gt;&amp;\n</pre>')
  })
})
