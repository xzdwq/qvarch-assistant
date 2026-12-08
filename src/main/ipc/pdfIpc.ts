import { cleanConvertOptions } from '../../shared/pdfConvert/constants'
import { PdfConverter } from '../pdfConvert/pdfConverter'
import { handle } from './router'

/** PDF signing's documents: a spreadsheet's print setup read, any document turned into PDF. */
export function registerPdfIpc(): void {
  const converter = new PdfConverter()
  const bytesOf = (v: unknown): Uint8Array => {
    if (!(v instanceof Uint8Array)) throw new Error('Нет содержимого файла')
    return v
  }
  handle('pdfConvertInspect', (_e, name, bytes) => converter.inspect(String(name ?? ''), bytesOf(bytes)))
  handle('pdfConvert', (_e, name, bytes, options) => converter.convert(String(name ?? ''), bytesOf(bytes), cleanConvertOptions(options)))
}
