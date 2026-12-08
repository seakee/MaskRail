import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

/**
 * Generates a deterministic 2-page synthetic PDF in memory with real selectable
 * text streams and document metadata (Title / Author) for local demo & verification.
 *
 * Uses built-in PDF StandardFonts (WinAnsi ASCII) so zero external font fetches
 * or network requests are ever required.
 */
export async function createSyntheticSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('Incident Report — Synthetic Local Sample')
  doc.setAuthor('oncall.alice@internal.example')
  doc.setSubject('Synthetic troubleshooting dump for local PDF redaction testing')
  doc.setCreator('MaskRail Synthetic Sample Builder')
  doc.setProducer('MaskRail Local Sample')

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)
  const fontMono = await doc.embedFont(StandardFonts.Courier)
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica)

  // Page 1: Incident Summary & Credentials Dump
  const p1 = doc.addPage([595.28, 841.89]) // A4 portrait
  p1.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.985, 0.988, 0.985) })
  p1.drawRectangle({ x: 40, y: 742, width: 515.28, height: 60, color: rgb(0.075, 0.088, 0.084) })
  p1.drawText('MASKRAIL SYNTHETIC INCIDENT REPORT (PAGE 1 / 2)', {
    x: 56,
    y: 774,
    size: 14,
    font: fontBold,
    color: rgb(0.96, 0.97, 0.96),
  })
  p1.drawText('Generated locally in memory · Safe synthetic test data · Zero network uploads', {
    x: 56,
    y: 754,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.68, 0.74, 0.72),
  })

  const page1Rows: Array<{ key: string; value: string; sensitive: boolean }> = [
    { key: 'INCIDENT_ID', value: 'INC-2026-1208-EDGE-042', sensitive: false },
    { key: 'TIMESTAMP_UTC', value: '2026-12-08T10:24:15Z', sensitive: false },
    { key: 'ONCALL_EMAIL', value: 'oncall.alice@internal.example', sensitive: true },
    { key: 'SOURCE_IP', value: '10.24.18.42 (ap-southeast-1a)', sensitive: true },
    { key: 'API_KEY', value: 'mr-demo-syntheticKey9876543210', sensitive: true },
    { key: 'DATABASE_URL', value: 'postgres://svc:SyntheticPass99@db.internal:5432/prod', sensitive: true },
    { key: 'WEBHOOK_TOKEN', value: 'https://hooks.example.test/services/T000/B000/DEMO01', sensitive: true },
    { key: 'SUMMARY', value: 'HTTP 502 Bad Gateway after upstream pool saturation (30000ms)', sensitive: false },
  ]

  let y1 = 696
  for (const row of page1Rows) {
    p1.drawText(row.key, {
      x: 48,
      y: y1,
      size: 10,
      font: fontBold,
      color: rgb(0.32, 0.36, 0.35),
    })
    if (row.sensitive) {
      p1.drawRectangle({
        x: 168,
        y: y1 - 8,
        width: 382,
        height: 24,
        color: rgb(0.996, 0.953, 0.78),
        borderColor: rgb(0.91, 0.72, 0.25),
        borderWidth: 0.75,
      })
    }
    p1.drawText(row.value, {
      x: 176,
      y: y1,
      size: 10.5,
      font: fontMono,
      color: rgb(0.09, 0.11, 0.1),
    })
    y1 -= 42
  }

  p1.drawText('Tip: Drag redaction boxes over the highlighted rows above, then switch to Page 2.', {
    x: 48,
    y: 120,
    size: 10,
    font: fontRegular,
    color: rgb(0.36, 0.4, 0.39),
  })
  p1.drawText('Exporting rebuilds a clean raster PDF and removes all selectable text layers & metadata.', {
    x: 48,
    y: 102,
    size: 10,
    font: fontRegular,
    color: rgb(0.36, 0.4, 0.39),
  })

  // Page 2: Billing & Customer Reference Attachment
  const p2 = doc.addPage([595.28, 841.89])
  p2.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.985, 0.988, 0.985) })
  p2.drawRectangle({ x: 40, y: 742, width: 515.28, height: 60, color: rgb(0.075, 0.088, 0.084) })
  p2.drawText('MASKRAIL SYNTHETIC AUDIT APPENDIX (PAGE 2 / 2)', {
    x: 56,
    y: 774,
    size: 14,
    font: fontBold,
    color: rgb(0.96, 0.97, 0.96),
  })
  p2.drawText('Page-isolated redactions — boxes drawn on Page 1 never bleed onto Page 2', {
    x: 56,
    y: 754,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.68, 0.74, 0.72),
  })

  const page2Rows: Array<{ key: string; value: string; sensitive: boolean }> = [
    { key: 'TENANT_REGION', value: 'eu-central-1 (sandbox)', sensitive: false },
    { key: 'ACCOUNT_HOLDER', value: 'Jane Example (Customer #90421)', sensitive: true },
    { key: 'CONTACT_PHONE', value: '+1-415-555-0199', sensitive: true },
    { key: 'SESSION_COOKIE', value: 'session_id=mr_demo_99887766554433221100', sensitive: true },
    { key: 'RESOLUTION', value: 'Rotated synthetic credentials and drained idle gateway nodes', sensitive: false },
  ]

  let y2 = 696
  for (const row of page2Rows) {
    p2.drawText(row.key, {
      x: 48,
      y: y2,
      size: 10,
      font: fontBold,
      color: rgb(0.32, 0.36, 0.35),
    })
    if (row.sensitive) {
      p2.drawRectangle({
        x: 168,
        y: y2 - 8,
        width: 382,
        height: 24,
        color: rgb(0.996, 0.953, 0.78),
        borderColor: rgb(0.91, 0.72, 0.25),
        borderWidth: 0.75,
      })
    }
    p2.drawText(row.value, {
      x: 176,
      y: y2,
      size: 10.5,
      font: fontMono,
      color: rgb(0.09, 0.11, 0.1),
    })
    y2 -= 44
  }

  return doc.save()
}
