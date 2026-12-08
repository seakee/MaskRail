import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import {
  LocalPdfError,
  validatePdfBytes,
  validatePdfPageCount,
  type PdfDocumentLike,
  type PdfPageLike,
} from '@maskrail/pdf-redactor-core'

let workerConfigured = false

/**
 * Loads local PDF bytes via `pdfjs-dist` with a Vite-bundled local worker
 * (zero CDN calls; this module lives inside the route-lazy PdfRedactorPage chunk).
 */
export async function openLocalPdfBytes(bytes: Uint8Array): Promise<PdfDocumentLike> {
  validatePdfBytes(bytes)

  if (!workerConfigured) {
    GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).href
    workerConfigured = true
  }

  // Copy buffer because PDF.js transfers the underlying ArrayBuffer to the worker
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)

  const loadingTask = getDocument({
    data: copy,
    useWorkerFetch: false,
  })

  try {
    const doc = await loadingTask.promise
    try {
      validatePdfPageCount(doc.numPages)
    } catch (validationErr) {
      await loadingTask.destroy()
      throw validationErr
    }

    return {
      numPages: doc.numPages,
      async getPage(pageNumber: number): Promise<PdfPageLike> {
        const page = await doc.getPage(pageNumber)
        return page as unknown as PdfPageLike
      },
      async destroy(): Promise<void> {
        await loadingTask.destroy()
      },
    }
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined)
    if (error instanceof LocalPdfError) {
      throw error
    }
    const name =
      error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
    if (name === 'PasswordException') {
      throw new LocalPdfError(
        'encrypted-pdf',
        'Password-protected PDF files are not supported in the open-source MVP.',
      )
    }
    throw new LocalPdfError('decode-failed', 'Unable to decode this PDF locally.')
  }
}
