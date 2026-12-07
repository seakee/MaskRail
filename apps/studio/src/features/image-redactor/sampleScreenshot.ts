/**
 * Generates a synthetic developer-console screenshot purely on a local canvas
 * so users can test image redaction immediately with zero external requests
 * and zero real credentials.
 */
export function createSampleScreenshotCanvas(locale: 'en' | 'zh-CN'): HTMLCanvasElement {
  const width = 960
  const height = 540
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return canvas
  }

  // Backdrop
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, width, height)

  // Window frame
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(36, 32, width - 72, height - 64)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 2
  ctx.strokeRect(36, 32, width - 72, height - 64)

  // Top bar
  ctx.fillStyle = '#0b1220'
  ctx.fillRect(36, 32, width - 72, 44)

  const dotColors = ['#ef4444', '#f59e0b', '#22c55e']
  dotColors.forEach((color, idx) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(62 + idx * 20, 54, 6, 0, Math.PI * 2)
    ctx.fill()
  })

  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(
    locale === 'zh-CN'
      ? 'prod-api-gateway — 排障截图示例（合成虚构数据）'
      : 'prod-api-gateway — Synthetic Troubleshooting Screenshot',
    132,
    59,
  )

  // Section badge
  ctx.fillStyle = '#0f766e'
  ctx.fillRect(64, 102, 168, 28)
  ctx.fillStyle = '#f8fafc'
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText('ENV / REQUEST DUMP', 76, 121)

  // Synthetic sensitive lines
  const rows: Array<{ label: string; value: string; highlight: boolean }> = [
    { label: 'TIMESTAMP', value: '2026-12-08T09:18:42Z', highlight: false },
    { label: 'OPERATOR', value: 'alice.chen@internal.example', highlight: true },
    { label: 'CLIENT_IP', value: '10.42.18.204 (ap-southeast-1)', highlight: true },
    { label: 'AUTHORIZATION', value: 'Bearer sk-demo-9f4a2c8e1b7d03a6c5e9f1b2', highlight: true },
    { label: 'DATABASE_URL', value: 'postgres://ops:DemoPass2026@db.internal:5432/prod', highlight: true },
    { label: 'WEBHOOK_URL', value: 'https://hooks.example.test/services/T000/B000/XXXX', highlight: true },
    { label: 'STATUS', value: 'HTTP 502 Bad Gateway · upstream timeout after 30000ms', highlight: false },
  ]

  let y = 172
  for (const row of rows) {
    ctx.fillStyle = '#64748b'
    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(row.label, 64, y)

    if (row.highlight) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)'
      ctx.fillRect(216, y - 20, 668, 30)
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)'
      ctx.lineWidth = 1
      ctx.strokeRect(216, y - 20, 668, 30)
      ctx.fillStyle = '#fde68a'
    } else {
      ctx.fillStyle = '#cbd5e1'
    }

    ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(row.value, 228, y)
    y += 46
  }

  // Footer note inside sample image
  ctx.fillStyle = '#475569'
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(
    locale === 'zh-CN'
      ? '提示：在上方高亮敏感字段上拖拽画框即可本地打码，支持黑框 / 马赛克 / 模糊。'
      : 'Tip: Drag boxes over the highlighted values above to redact locally with black, mosaic, or blur.',
    64,
    492,
  )

  return canvas
}
