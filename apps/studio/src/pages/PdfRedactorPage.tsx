import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
} from 'react'
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
  type HistoryState,
} from '@maskrail/image-redactor-core'
import {
  LocalPdfError,
  buildSanitizedPdfFilename,
  countAreasByPage,
  createSyntheticSamplePdfBytes,
  exportRedactedPdfDocument,
  filterAreasForPage,
  isMeaningfulNormalizedRect,
  mapClientPointToNormalized,
  normalizeNormalizedRect,
  renderPdfPageToCanvas,
  validateLocalPdfFile,
  type PdfDocumentLike,
  type PdfDraftArea,
  type PdfRedactionArea,
} from '@maskrail/pdf-redactor-core'
import { openLocalPdfBytes } from '../features/pdf-redactor/pdfLoader'
import { useI18n } from '../i18n'

type LoadedPdf = {
  doc: PdfDocumentLike
  name: string
  numPages: number
}

type StatusMessage = {
  kind: 'info' | 'success' | 'error'
  message: string
}

function createAreaId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pdf-area-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function PdfRedactorPage() {
  const { t } = useI18n()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const renderSeqRef = useRef(0)

  const [loadedPdf, setLoadedPdf] = useState<LoadedPdf | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSizePx, setPageSizePx] = useState<{ width: number; height: number } | null>(null)
  const [history, setHistory] = useState<HistoryState<PdfRedactionArea[]>>(() => createHistory([]))
  const [draft, setDraft] = useState<PdfDraftArea | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null)
  const [clearPending, setClearPending] = useState(false)
  const [status, setStatus] = useState<StatusMessage | null>(null)

  const allAreas = history.present
  const currentPageAreas = useMemo(
    () => filterAreasForPage(allAreas, pageIndex),
    [allAreas, pageIndex],
  )
  const areasByPage = useMemo(() => countAreasByPage(allAreas), [allAreas])

  const disposeCurrentDoc = useCallback((doc: PdfDocumentLike | null | undefined) => {
    if (doc?.destroy) {
      void Promise.resolve(doc.destroy()).catch(() => undefined)
    }
  }, [])

  // Cleanup PDF.js worker document on unmount
  const loadedDocRef = useRef<PdfDocumentLike | null>(null)
  loadedDocRef.current = loadedPdf?.doc ?? null
  useEffect(() => {
    return () => {
      disposeCurrentDoc(loadedDocRef.current)
    }
  }, [disposeCurrentDoc])

  // Render active page + apply page-isolated black-box pixel redactions
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !loadedPdf) {
      setPageSizePx(null)
      return
    }

    const seq = ++renderSeqRef.current
    let cancelled = false

    void (async () => {
      try {
        const page = await loadedPdf.doc.getPage(pageIndex + 1)
        if (cancelled || seq !== renderSeqRef.current) {
          return
        }
        await renderPdfPageToCanvas(page, pageIndex, canvas, allAreas, {
          scale: 1.5,
        })
        if (cancelled || seq !== renderSeqRef.current) {
          return
        }
        setPageSizePx({ width: canvas.width, height: canvas.height })
      } catch {
        if (!cancelled && seq === renderSeqRef.current) {
          setStatus({ kind: 'error', message: t('pdf.error.renderFailed') })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [loadedPdf, pageIndex, allAreas, t])

  useEffect(() => {
    if (!clearPending) {
      return
    }
    const timer = window.setTimeout(() => setClearPending(false), 4000)
    return () => window.clearTimeout(timer)
  }, [clearPending])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        setHistory((current) => undoHistory(current))
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault()
        setHistory((current) => redoHistory(current))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const resetDocumentState = useCallback(
    (nextDoc: LoadedPdf | null) => {
      setLoadedPdf((prev) => {
        if (prev && prev.doc !== nextDoc?.doc) {
          disposeCurrentDoc(prev.doc)
        }
        return nextDoc
      })
      setPageIndex(0)
      setHistory(resetHistory([]))
      setDraft(null)
      setClearPending(false)
    },
    [disposeCurrentDoc],
  )

  const mapErrorToMessage = useCallback(
    (error: unknown): string => {
      const code = error instanceof LocalPdfError ? error.code : 'decode-failed'
      switch (code) {
        case 'unsupported-type':
          return t('pdf.error.unsupportedType')
        case 'invalid-header':
          return t('pdf.error.invalidHeader')
        case 'file-too-large':
          return t('pdf.error.fileTooLarge')
        case 'too-many-pages':
          return t('pdf.error.tooManyPages')
        case 'encrypted-pdf':
          return t('pdf.error.encryptedPdf')
        case 'export-failed':
          return t('pdf.error.exportFailed')
        default:
          return t('pdf.error.decodeFailed')
      }
    },
    [t],
  )

  const loadPdfFromBytes = useCallback(
    async (bytes: Uint8Array, name: string, isSample: boolean) => {
      setIsLoading(true)
      setStatus({ kind: 'info', message: t('pdf.loading') })
      try {
        const doc = await openLocalPdfBytes(bytes)
        resetDocumentState({ doc, name, numPages: doc.numPages })
        setStatus({
          kind: 'success',
          message: isSample
            ? t('pdf.sampleLoaded', { pages: doc.numPages })
            : t('pdf.fileLoaded', { name, pages: doc.numPages }),
        })
      } catch (error) {
        // Always reset previous document on load error so stale sensitive pages never linger
        resetDocumentState(null)
        setStatus({ kind: 'error', message: mapErrorToMessage(error) })
      } finally {
        setIsLoading(false)
      }
    },
    [mapErrorToMessage, resetDocumentState, t],
  )

  const loadFile = useCallback(
    async (file: File) => {
      try {
        validateLocalPdfFile(file)
        const bytes = new Uint8Array(await file.arrayBuffer())
        await loadPdfFromBytes(bytes, file.name || 'document.pdf', false)
      } catch (error) {
        resetDocumentState(null)
        setStatus({ kind: 'error', message: mapErrorToMessage(error) })
      }
    },
    [loadPdfFromBytes, mapErrorToMessage, resetDocumentState],
  )

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file) {
      void loadFile(file)
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setIsDraggingFile(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      void loadFile(file)
    }
  }

  async function handleLoadSample() {
    if (isLoading || exportProgress) {
      return
    }
    setIsLoading(true)
    setStatus({ kind: 'info', message: t('pdf.loading') })
    try {
      const sampleBytes = await createSyntheticSamplePdfBytes()
      await loadPdfFromBytes(sampleBytes, 'sample-incident-report.pdf', true)
    } catch (error) {
      resetDocumentState(null)
      setStatus({ kind: 'error', message: mapErrorToMessage(error) })
      setIsLoading(false)
    }
  }

  function getNormalizedPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas || !loadedPdf) {
      return null
    }
    return mapClientPointToNormalized(
      { x: event.clientX, y: event.clientY },
      canvas.getBoundingClientRect(),
    )
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!loadedPdf || exportProgress || event.button !== 0) {
      return
    }
    const point = getNormalizedPoint(event)
    if (!point) {
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraft({
      pageIndex,
      startX: point.x,
      startY: point.y,
      currentX: point.x,
      currentY: point.y,
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!draft) {
      return
    }
    const point = getNormalizedPoint(event)
    if (!point) {
      return
    }
    setDraft((current) =>
      current ? { ...current, currentX: point.x, currentY: point.y } : null,
    )
  }

  function commitDraft(finalDraft: PdfDraftArea | null) {
    setDraft(null)
    if (!finalDraft || !loadedPdf) {
      return
    }
    const canvas = canvasRef.current
    const size = pageSizePx ?? (canvas ? { width: canvas.width, height: canvas.height } : null)
    if (!size) {
      return
    }
    const rect = normalizeNormalizedRect(
      { x: finalDraft.startX, y: finalDraft.startY },
      { x: finalDraft.currentX, y: finalDraft.currentY },
    )
    if (!isMeaningfulNormalizedRect(rect, size, 4)) {
      return
    }
    const nextArea: PdfRedactionArea = {
      id: createAreaId(),
      pageIndex: finalDraft.pageIndex,
      ...rect,
      mode: 'black',
    }
    setHistory((current) => pushHistory(current, [...current.present, nextArea]))
    setClearPending(false)
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (!draft) {
      return
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const point = getNormalizedPoint(event)
    commitDraft(
      point ? { ...draft, currentX: point.x, currentY: point.y } : draft,
    )
  }

  function handleRemoveArea(id: string) {
    setHistory((current) =>
      pushHistory(
        current,
        current.present.filter((item) => item.id !== id),
      ),
    )
  }

  function handleRequestClear() {
    if (!loadedPdf || exportProgress) {
      return
    }
    if (!clearPending) {
      setClearPending(true)
      return
    }
    resetDocumentState(null)
    setStatus(null)
  }

  async function handleExportPdf() {
    if (!loadedPdf || exportProgress) {
      return
    }
    setExportProgress({ done: 0, total: loadedPdf.numPages })
    setStatus({
      kind: 'info',
      message: t('pdf.exportingProgress', { done: 0, total: loadedPdf.numPages }),
    })
    try {
      const rebuiltBytes = await exportRedactedPdfDocument(loadedPdf.doc, allAreas, {
        exportScale: 2.0,
        pageFormat: 'image/png',
        onProgress: (done, total) => {
          setExportProgress({ done, total })
          setStatus({ kind: 'info', message: t('pdf.exportingProgress', { done, total }) })
        },
      })
      const filename = buildSanitizedPdfFilename(loadedPdf.name)
      const blob = new Blob([new Uint8Array(rebuiltBytes)], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus({ kind: 'success', message: t('pdf.exported', { name: filename }) })
    } catch (error) {
      setStatus({ kind: 'error', message: mapErrorToMessage(error) })
    } finally {
      setExportProgress(null)
    }
  }

  const draftPreviewStyle = useMemo(() => {
    if (!draft || draft.pageIndex !== pageIndex) {
      return null
    }
    const rect = normalizeNormalizedRect(
      { x: draft.startX, y: draft.startY },
      { x: draft.currentX, y: draft.currentY },
    )
    return {
      left: `${rect.x * 100}%`,
      top: `${rect.y * 100}%`,
      width: `${rect.width * 100}%`,
      height: `${rect.height * 100}%`,
    }
  }, [draft, pageIndex])

  return (
    <>
      <section className="page-head">
        <p className="eyebrow">{t('pdf.eyebrow')}</p>
        <h1>{t('pdf.title')}</h1>
        <p>{t('pdf.description')}</p>
      </section>

      <section className="panel flush">
        <div className="toolbar-row">
          <div className="button-row">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="visually-hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              className={`button compact${loadedPdf ? '' : ' primary'}`}
              disabled={isLoading || Boolean(exportProgress)}
              onClick={() => fileInputRef.current?.click()}
            >
              {loadedPdf ? t('pdf.replacePdf') : t('pdf.selectPdf')}
            </button>
            <button
              type="button"
              className="button compact"
              disabled={isLoading || Boolean(exportProgress)}
              onClick={() => void handleLoadSample()}
            >
              {t('pdf.loadSample')}
            </button>
          </div>

          <div className="button-row" role="group" aria-label={t('pdf.pageNavGroup')}>
            <button
              type="button"
              className="button compact"
              data-testid="pdf-prev-page"
              disabled={!loadedPdf || pageIndex <= 0 || Boolean(exportProgress)}
              onClick={() => {
                setDraft(null)
                setPageIndex((current) => Math.max(0, current - 1))
              }}
            >
              {t('pdf.prevPage')}
            </button>
            <span className="badge" data-testid="pdf-page-indicator">
              {loadedPdf
                ? t('pdf.pageIndicator', { current: pageIndex + 1, total: loadedPdf.numPages })
                : t('pdf.noPages')}
            </span>
            <button
              type="button"
              className="button compact"
              data-testid="pdf-next-page"
              disabled={!loadedPdf || pageIndex >= loadedPdf.numPages - 1 || Boolean(exportProgress)}
              onClick={() => {
                setDraft(null)
                setPageIndex((current) =>
                  loadedPdf ? Math.min(loadedPdf.numPages - 1, current + 1) : 0,
                )
              }}
            >
              {t('pdf.nextPage')}
            </button>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="button compact"
              disabled={!canUndo(history) || Boolean(exportProgress)}
              onClick={() => setHistory((current) => undoHistory(current))}
            >
              {t('common.undo')}
            </button>
            <button
              type="button"
              className="button compact"
              disabled={!canRedo(history) || Boolean(exportProgress)}
              onClick={() => setHistory((current) => redoHistory(current))}
            >
              {t('common.redo')}
            </button>
            <button
              type="button"
              className={`button compact${clearPending ? ' danger' : ''}`}
              disabled={!loadedPdf || Boolean(exportProgress)}
              onClick={handleRequestClear}
            >
              {clearPending ? t('pdf.confirmClear') : t('common.clear')}
            </button>
          </div>
        </div>

        {status ? (
          <div className={`status-banner ${status.kind}`} role="status" data-testid="pdf-status">
            {status.message}
          </div>
        ) : null}

        <div className="image-workspace-grid">
          <div
            className={`image-stage${isDraggingFile ? ' dragging' : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setIsDraggingFile(true)
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDrop}
          >
            {loadedPdf ? (
              <div className="image-canvas-wrap">
                <canvas
                  ref={canvasRef}
                  className="image-redactor-canvas"
                  data-testid="pdf-redactor-canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={() => setDraft(null)}
                />
                {draftPreviewStyle ? (
                  <div className="image-draft-box" style={draftPreviewStyle} />
                ) : null}
              </div>
            ) : (
              <div className="image-empty-state">
                <strong>{t('pdf.emptyTitle')}</strong>
                <p className="muted">{t('pdf.emptyBody')}</p>
                <p className="muted">{t('pdf.limitsHint')}</p>
              </div>
            )}
          </div>

          <aside className="image-sidebar">
            <div className="image-sidebar-section">
              <div className="panel-heading">
                <h2>{t('pdf.exportTitle')}</h2>
                {loadedPdf ? (
                  <span className="badge" data-testid="pdf-total-regions">
                    {t('pdf.totalRegions', { count: allAreas.length })}
                  </span>
                ) : null}
              </div>

              <div className="button-row" style={{ marginTop: '0.7rem' }}>
                <button
                  type="button"
                  className={`button compact${loadedPdf ? ' primary' : ''}`}
                  data-testid="pdf-export-button"
                  disabled={!loadedPdf || Boolean(exportProgress)}
                  onClick={() => void handleExportPdf()}
                >
                  {exportProgress
                    ? t('pdf.exportingShort', {
                        done: exportProgress.done,
                        total: exportProgress.total,
                      })
                    : t('pdf.download')}
                </button>
              </div>

              <p className="muted" style={{ marginTop: '0.65rem', fontSize: '0.8rem' }}>
                {t('pdf.rebuildNote')}
              </p>
            </div>

            <div className="image-sidebar-section">
              <div className="panel-heading">
                <h2>{t('pdf.pageRegionsTitle')}</h2>
                <span className="badge" data-testid="pdf-page-region-count">
                  {currentPageAreas.length}
                </span>
              </div>

              {loadedPdf && areasByPage.size > 0 ? (
                <p className="muted" style={{ fontSize: '0.78rem', marginBottom: '0.5rem' }}>
                  {t('pdf.pagesWithMarks', { count: areasByPage.size })}
                </p>
              ) : null}

              {currentPageAreas.length === 0 ? (
                <p className="muted" style={{ fontSize: '0.84rem' }}>
                  {t('pdf.noRegionsOnPage')}
                </p>
              ) : (
                <ul className="image-region-list">
                  {currentPageAreas.map((area, idx) => (
                    <li key={area.id} className="image-region-item">
                      <span>
                        <strong>#{idx + 1}</strong> {t('image.mode.black')} ·{' '}
                        {Math.round(area.width * 100)}%×{Math.round(area.height * 100)}%
                      </span>
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => handleRemoveArea(area.id)}
                      >
                        {t('pdf.removeRegion')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="image-sidebar-section">
              <h2>{t('pdf.caveatsTitle')}</h2>
              <ul className="image-caveats-list">
                <li>{t('pdf.caveatVisualOnly')}</li>
                <li>{t('pdf.caveatNoTextLayer')}</li>
                <li>{t('pdf.caveatMemoryLimits')}</li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  )
}
