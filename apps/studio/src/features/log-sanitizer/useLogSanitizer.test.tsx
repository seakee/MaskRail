import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useLogSanitizer } from './useLogSanitizer'

let root: Root
let container: HTMLDivElement
let sanitizer: ReturnType<typeof useLogSanitizer> | null = null

function Harness() {
  sanitizer = useLogSanitizer()
  return null
}

function currentSanitizer() {
  if (!sanitizer) {
    throw new Error('Sanitizer hook was not rendered')
  }
  return sanitizer
}

describe('useLogSanitizer', () => {
  beforeEach(() => {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    act(() => {
      root.render(<Harness />)
    })
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    sanitizer = null
  })

  it('clears stale redacted output when a finding is toggled', () => {
    const input = [
      'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890',
      'Contact user@example.com',
    ].join('\n')

    act(() => {
      currentSanitizer().setInput(input)
    })
    act(() => {
      currentSanitizer().scan()
    })

    const emailFinding = currentSanitizer().findings.find((finding) => finding.ruleId === 'email')
    expect(emailFinding).toBeDefined()

    act(() => {
      currentSanitizer().redact()
    })
    expect(currentSanitizer().output).not.toContain('user@example.com')

    act(() => {
      currentSanitizer().toggleFinding(emailFinding!.id, false)
    })
    expect(currentSanitizer().output).toBe('')

    let redacted = ''
    act(() => {
      redacted = currentSanitizer().redact().output
    })
    expect(redacted).toContain('user@example.com')
    expect(redacted).not.toContain('abcdefghijklmnop.qrstuvwxyz.1234567890')
  })

  it('scans before export when the user has not run scan manually', () => {
    const input = 'Authorization: Bearer abcdefghijklmnop.qrstuvwxyz.1234567890'

    act(() => {
      currentSanitizer().setInput(input)
    })

    let exported = ''
    act(() => {
      exported = currentSanitizer().redactForExport().output
    })

    expect(exported).toContain('Authorization: [REDACTED_AUTHORIZATION_1]')
    expect(exported).not.toContain('abcdefghijklmnop.qrstuvwxyz.1234567890')
    expect(currentSanitizer().findings.some((finding) => finding.ruleId === 'authorization-header')).toBe(true)
  })
})
