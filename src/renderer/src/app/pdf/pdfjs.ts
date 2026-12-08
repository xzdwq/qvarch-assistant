import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// (one place sets the worker: the signing pages and the conversion's preview read PDFs alike)
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjs }
export type PdfDoc = pdfjs.PDFDocumentProxy
