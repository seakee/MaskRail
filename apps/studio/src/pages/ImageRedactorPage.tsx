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
  DEFAULT_BLUR_RADIUS,
  DEFAULT_MOSAIC_BLOCK_SIZE,
  LocalImageError,
  buildSanitizedFilename,
  canRedo,
  canUndo,
  clipRectToCanvas,
  createHistory,
  decodeLocalImageFile,
  exportCanvasToBlob,
  isMeaningfulRect,
  mapClientPointToCanvas,
  normalizeRect,
  pushHistory,
  redoHistory,
  renderRedactedCanvas,
  resetHistory,
  undoHistory,
  type CanvasImageSourceLike,
  type DraftRegion,
  type ExportFormat,
  type HistoryState,
  type RedactionMode,
  type RedactionRegion,
} from '@maskrail/image-redactor-core'
import { PageHeader } from '../components/PageHeader'
import { createSampleScreenshotCanvas } from '../features/image-redactor/sampleScreenshot'
import { useI18n } from '../i18n'
import { downloadBlob } from '../utils/download'

interface LoadedImageMeta {
  source: CanvasImageSourceLike
  name: string
  width: number
  height: number
}

function createRegionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `region-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function ImageRedactorPage() {
  const { locale, t } = useI18n()
  const [image, setImage] = useState<LoadedImageMeta | null>(null)
  const [history, setHistory] = useState<HistoryState<RedactionRegion[]>>(() => createHistory([]))
  const [mode, setMode] = useState<RedactionMode>('black')
  const [mosaicStrength, setMosaicStrength] = useState<number>(DEFAULT_MOSAIC_BLOCK_SIZE)
  const [blurStrength, setBlurStrength] = useState<number>(DEFAULT_BLUR_RADIUS)
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png')
  const [draft, setDraft] = useState<DraftRegion | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [clearPending, setClearPending] = useState(false)
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const [copiedImage, setCopiedImage] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const regions = history.present
  const currentStrength = mode === 'mosaic' ? mosaicStrength : mode === 'blur' ? blurStrength : undefined

  const modeLabel = useCallback(
    (value: RedactionMode) => {
      if (value === 'black') return t('image.mode.black')
      if (value === 'mosaic') return t('image.mode.mosaic')
      return t('image.mode.blur')
    },
    [t],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image) {
      return
    }
    try {
      renderRedactedCanvas(canvas, image.source, regions)
    } catch {
      setStatus({ kind: 'error', message: t('image.error.decodeFailed') })
    }
  }, [image, regions, t])

  useEffect(() => {
    if (!clearPending) {
      return
    }
    const timer = window.setTimeout(() => setClearPending(false), 4000)
    return () => window.clearTimeout(timer)
  }, [clearPending])

  const loadFile = useCallback(
    async (file: File) => {
      try {
        const decoded = await decodeLocalImageFile(file)
        setImage({
          source: decoded,
          name: file.name || 'clipboard.png',
          width: decoded.naturalWidth,
          height: decoded.naturalHeight,
        })
        setHistory(resetHistory([]))
        setDraft(null)
        setClearPending(false)
        setStatus({
          kind: 'success',
          message: t('image.fileLoaded', {
            name: file.name || 'clipboard.png',
            width: decoded.naturalWidth,
            height: decoded.naturalHeight,
          }),
        })
      } catch (error) {
        const code = error instanceof LocalImageError ? error.code : 'decode-failed'
        const message =
          code === 'unsupported-type'
            ? t('image.error.unsupportedType')
            : code === 'file-too-large'
              ? t('image.error.fileTooLarge')
              : code === 'dimensions-too-large'
                ? t('image.error.dimensionsTooLarge')
                : t('image.error.decodeFailed')
        setStatus({ kind: 'error', message })
      }
    },
    [t],
  )

  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items
      if (!items) {
        return
      }
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            event.preventDefault()
            void loadFile(file)
            return
          }
        }
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [loadFile])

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

  function handleLoadSample() {
    const sampleCanvas = createSampleScreenshotCanvas(locale)
    setImage({
      source: sampleCanvas,
      name: 'sample-console.png',
      width: sampleCanvas.width,
      height: sampleCanvas.height,
    })
    setHistory(resetHistory([]))
    setDraft(null)
    setClearPending(false)
    setStatus({
      kind: 'success',
      message: t('image.sampleLoaded', { width: sampleCanvas.width, height: sampleCanvas.height }),
    })
  }

  function getPointFromPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas || !image) {
      return null
    }
    const displayRect = canvas.getBoundingClientRect()
    return mapClientPointToCanvas(
      { x: event.clientX, y: event.clientY },
      displayRect,
      { width: image.width, height: image.height },
    )
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!image || event.button !== 0) {
      return
    }
    const point = getPointFromPointer(event)
    if (!point) {
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraft({
      start: point,
      current: point,
      mode,
      strength: currentStrength,
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!draft) {
      return
    }
    const point = getPointFromPointer(event)
    if (!point) {
      return
    }
    setDraft((current) => (current ? { ...current, current: point } : null))
  }

  function commitDraft(finalDraft: DraftRegion | null) {
    setDraft(null)
    if (!finalDraft || !image) {
      return
    }
    const normalized = normalizeRect(finalDraft.start, finalDraft.current)
    if (!isMeaningfulRect(normalized, 4)) {
      return
    }
    const clipped = clipRectToCanvas(normalized, { width: image.width, height: image.height })
    if (!clipped) {
      return
    }

    const nextRegion: RedactionRegion = {
      id: createRegionId(),
      x: clipped.x,
      y: clipped.y,
      width: clipped.width,
      height: clipped.height,
      mode: finalDraft.mode,
      strength: finalDraft.strength,
    }
    setHistory((current) => pushHistory(current, [...current.present, nextRegion]))
    setClearPending(false)
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (!draft) {
      return
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    commitDraft(draft)
  }

  function handleRemoveRegion(id: string) {
    setHistory((current) =>
      pushHistory(
        current,
        current.present.filter((item) => item.id !== id),
      ),
    )
  }

  function handleRequestClear() {
    if (!image) {
      return
    }
    if (!clearPending) {
      setClearPending(true)
      return
    }
    setImage(null)
    setHistory(resetHistory([]))
    setDraft(null)
    setClearPending(false)
    setStatus(null)
  }

  async function handleExport() {
    const canvas = canvasRef.current
    if (!canvas || !image) {
      return
    }
    try {
      const blob = await exportCanvasToBlob(canvas, { format: exportFormat, quality: 0.92 })
      const filename = buildSanitizedFilename(image.name, exportFormat)
      downloadBlob(blob, filename)
      setStatus({ kind: 'success', message: t('image.exported', { name: filename }) })
    } catch {
      setStatus({ kind: 'error', message: t('image.error.exportFailed') })
    }
  }

  async function handleCopyImage() {
    const canvas = canvasRef.current
    if (!canvas || !image || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      setStatus({ kind: 'error', message: t('image.error.copyUnsupported') })
      return
    }
    try {
      const blob = await exportCanvasToBlob(canvas, { format: 'image/png' })
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopiedImage(true)
      window.setTimeout(() => setCopiedImage(false), 1800)
    } catch {
      setStatus({ kind: 'error', message: t('image.error.copyUnsupported') })
    }
  }

  const draftPreviewStyle = useMemo(() => {
    if (!draft || !image) {
      return null
    }
    const normalized = normalizeRect(draft.start, draft.current)
    return {
      left: `${(normalized.x / image.width) * 100}%`,
      top: `${(normalized.y / image.height) * 100}%`,
      width: `${(normalized.width / image.width) * 100}%`,
      height: `${(normalized.height / image.height) * 100}%`,
    }
  }, [draft, image])

  return (
    <>
      <PageHeader
        compact
        showLocalBadge
        eyebrow={t('image.eyebrow')}
        title={t('image.title')}
        description={t('image.description')}
      />

      <section className="panel flush">
        <div className="toolbar-row">
          <div className="button-row">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="visually-hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              className={`button compact${image ? '' : ' primary'}`}
              onClick={() => fileInputRef.current?.click()}
            >
              {image ? t('image.replaceImage') : t('image.selectImage')}
            </button>
            <button type="button" className="button compact" onClick={handleLoadSample}>
              {t('image.loadSample')}
            </button>
          </div>

          <div className="segmented" role="group" aria-label={t('image.modeGroup')}>
            {(['black', 'mosaic', 'blur'] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={`segmented-item${mode === item ? ' active' : ''}`}
                aria-pressed={mode === item}
                onClick={() => setMode(item)}
              >
                {modeLabel(item)}
              </button>
            ))}
          </div>

          <div className="button-row">
            <button
              type="button"
              className="button compact"
              disabled={!canUndo(history)}
              onClick={() => setHistory((current) => undoHistory(current))}
            >
              {t('common.undo')}
            </button>
            <button
              type="button"
              className="button compact"
              disabled={!canRedo(history)}
              onClick={() => setHistory((current) => redoHistory(current))}
            >
              {t('common.redo')}
            </button>
            <button
              type="button"
              className={`button compact${clearPending ? ' danger' : ''}`}
              disabled={!image}
              onClick={handleRequestClear}
            >
              {clearPending ? t('image.confirmClear') : t('common.clear')}
            </button>
          </div>
        </div>

        {mode !== 'black' ? (
          <div className="toolbar-row image-strength-bar">
            <label className="image-strength-control">
              <span>
                {mode === 'mosaic' ? t('image.mosaicSize') : t('image.blurRadius')}:{' '}
                <strong>{currentStrength}px</strong>
              </span>
              <input
                type="range"
                min={6}
                max={mode === 'mosaic' ? 40 : 32}
                step={2}
                value={currentStrength}
                onChange={(event) => {
                  const next = Number(event.currentTarget.value)
                  if (mode === 'mosaic') {
                    setMosaicStrength(next)
                  } else {
                    setBlurStrength(next)
                  }
                }}
              />
            </label>
            <span className="muted" style={{ fontSize: '0.82rem' }}>
              {t('image.highRiskBlackHint')}
            </span>
          </div>
        ) : null}

        {status ? (
          <div className={`status-banner ${status.kind}`} role="status">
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
            {image ? (
              <div className="image-canvas-wrap">
                <canvas
                  ref={canvasRef}
                  className="image-redactor-canvas"
                  data-testid="image-redactor-canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={() => setDraft(null)}
                />
                {draftPreviewStyle ? <div className="image-draft-box" style={draftPreviewStyle} /> : null}
              </div>
            ) : (
              <div className="image-empty-state">
                <strong>{t('image.emptyTitle')}</strong>
                <p className="muted">{t('image.emptyBody')}</p>
                <p className="muted">{t('image.limitsHint')}</p>
              </div>
            )}
          </div>

          <aside className="image-sidebar">
            <div className="image-sidebar-section">
              <div className="panel-heading">
                <h2>{t('image.exportTitle')}</h2>
                {image ? (
                  <span className="badge">
                    {image.width} × {image.height}
                  </span>
                ) : null}
              </div>

              <label className="image-format-field">
                <span>{t('image.formatLabel')}</span>
                <select
                  value={exportFormat}
                  onChange={(event) => setExportFormat(event.currentTarget.value as ExportFormat)}
                  disabled={!image}
                >
                  <option value="image/png">PNG (.png)</option>
                  <option value="image/webp">WebP (.webp)</option>
                  <option value="image/jpeg">JPEG (.jpg)</option>
                </select>
              </label>

              <div className="button-row" style={{ marginTop: '0.7rem' }}>
                <button
                  type="button"
                  className={`button compact${image ? ' primary' : ''}`}
                  disabled={!image}
                  onClick={() => void handleExport()}
                >
                  {t('image.download')}
                </button>
                <button
                  type="button"
                  className="button compact"
                  disabled={!image}
                  onClick={() => void handleCopyImage()}
                >
                  {copiedImage ? t('common.copied') : t('image.copyImage')}
                </button>
              </div>

              <p className="muted" style={{ marginTop: '0.65rem', fontSize: '0.8rem' }}>
                {t('image.metadataNote')}
              </p>
            </div>

            <div className="image-sidebar-section">
              <div className="panel-heading">
                <h2>{t('image.regionsTitle')}</h2>
                <span className="badge" data-testid="image-region-count">
                  {regions.length}
                </span>
              </div>

              {regions.length === 0 ? (
                <p className="muted" style={{ fontSize: '0.84rem' }}>
                  {t('image.noRegions')}
                </p>
              ) : (
                <ul className="image-region-list">
                  {regions.map((region, index) => (
                    <li key={region.id} className="image-region-item">
                      <span>
                        <strong>#{index + 1}</strong> {modeLabel(region.mode)} · {Math.round(region.width)}×
                        {Math.round(region.height)}
                      </span>
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => handleRemoveRegion(region.id)}
                      >
                        {t('image.removeRegion')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="image-sidebar-section">
              <h2>{t('image.caveatsTitle')}</h2>
              <ul className="image-caveats-list">
                <li>{t('image.caveatManual')}</li>
                <li>{t('image.caveatBlack')}</li>
                <li>{t('image.caveatLocal')}</li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  )
}
